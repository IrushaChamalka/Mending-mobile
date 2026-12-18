import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useForm, useWatch, type Control } from 'react-hook-form';
import Toast from 'react-native-toast-message';

import { adoptSessionTokens } from '@/features/auth';
import { useSyncPill, type SyncPillState } from '@/features/submission';
import { toApiError } from '@/shared/api/apiError';
import { logger } from '@/shared/lib/logger';
import { getPasswordStrength, type PasswordStrength } from '@/shared/utils/passwordStrength';

import {
  changePasswordFormSchema,
  type ChangePasswordFormValues,
} from '../data/changePasswordForm';
import { profileRepository } from '../data/profileRepository';

export interface ChangePasswordViewModel {
  control: Control<ChangePasswordFormValues>;
  /** For the meter under the new password; null while it is empty. */
  strength: PasswordStrength | null;
  /** Validates the fields and saves. Ignored while a save is running. */
  submit: () => void;
  focusNew: () => void;
  focusConfirm: () => void;
  isSubmitting: boolean;
  /** Offline, session ended, server error… Field errors show on the fields instead. */
  errorMessage: string | null;
  syncPill: SyncPillState;
  openSyncCenter: () => void;
  goBack: () => void;
}

function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/profile');
}

/**
 * Change password from the profile, against the real backend (POST /auth/change-password with the
 * current and the new password). The session stays signed in; success shows a toast and returns to
 * the profile. A wrong current password is a field error, never a sign-out.
 */
export function useChangePasswordViewModel(): ChangePasswordViewModel {
  const syncPill = useSyncPill();
  const { control, handleSubmit, setError, setFocus } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });
  const newPassword = useWatch({ control, name: 'newPassword' });

  const save = useMutation({
    mutationFn: (values: ChangePasswordFormValues) =>
      profileRepository.changePassword(values.currentPassword, values.newPassword),
    // Fail fast with the offline message: a password change is not queued for later.
    networkMode: 'always',
    onSuccess: (tokens) => {
      // The backend revoked every other session, this one included: switch to the new one now.
      if (tokens) void adoptSessionTokens(tokens);
      logger.breadcrumb('password_changed');
      Toast.show({ type: 'success', text1: 'Password changed.' });
      goBack();
    },
    onError: (error) => {
      const { fieldErrors } = toApiError(error);
      if (fieldErrors.currentPassword) {
        setError('currentPassword', { type: 'server', message: fieldErrors.currentPassword });
      }
      if (fieldErrors.newPassword) {
        setError('newPassword', { type: 'server', message: fieldErrors.newPassword });
      }
    },
  });

  const submitForm = handleSubmit((values) => {
    if (!save.isPending) save.mutate(values);
  });
  const error = save.error ? toApiError(save.error) : null;

  return {
    control,
    strength: getPasswordStrength(newPassword),
    submit: () => {
      void submitForm();
    },
    focusNew: () => {
      setFocus('newPassword');
    },
    focusConfirm: () => {
      setFocus('confirmPassword');
    },
    isSubmitting: save.isPending,
    errorMessage: error && !error.hasFieldErrors ? error.message : null,
    syncPill,
    openSyncCenter: () => {
      router.push('/sync');
    },
    goBack,
  };
}
