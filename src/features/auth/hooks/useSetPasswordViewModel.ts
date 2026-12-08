import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useForm, useWatch, type Control } from 'react-hook-form';

import { toApiError } from '@/shared/api/apiError';
import { getPasswordStrength, type PasswordStrength } from '@/shared/utils/passwordStrength';

import { newPasswordFormSchema, type NewPasswordFormValues } from '../data/passwordResetForm';
import {
  cancelPendingPasswordChange,
  completeFirstPassword,
  hasPendingPasswordChange,
} from '../services/session';

export interface SetPasswordViewModel {
  /** Opened without a sign-in waiting for its password (a restart, a stale link): back to sign-in. */
  mustRestart: boolean;
  control: Control<NewPasswordFormValues>;
  /** For the meter under the new password; null while it is empty. */
  strength: PasswordStrength | null;
  /** Validates both fields and saves. Ignored while a save is running. */
  submit: () => void;
  focusConfirm: () => void;
  isSubmitting: boolean;
  /** Temporary password changed meanwhile, offline… Field errors show on the fields instead. */
  errorMessage: string | null;
  goBack: () => void;
}

/**
 * Set your own password (E 1.6 layout) after signing in with the temporary password an admin
 * issued (POST /auth/first-time-password). Saving signs the user in: the session flips and the root
 * guard opens the app.
 */
export function useSetPasswordViewModel(): SetPasswordViewModel {
  const [mustRestart] = useState(() => !hasPendingPasswordChange());
  const { control, handleSubmit, setError, setFocus } = useForm<NewPasswordFormValues>({
    resolver: zodResolver(newPasswordFormSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });
  const newPassword = useWatch({ control, name: 'newPassword' });

  const save = useMutation({
    mutationFn: (values: NewPasswordFormValues) => completeFirstPassword(values.newPassword),
    networkMode: 'always',
    onError: (error) => {
      const message = toApiError(error).fieldErrors.newPassword;
      if (message) setError('newPassword', { type: 'server', message });
    },
  });

  const submitForm = handleSubmit((values) => {
    if (!save.isPending) save.mutate(values);
  });
  const error = save.error ? toApiError(save.error) : null;

  return {
    mustRestart,
    control,
    strength: getPasswordStrength(newPassword),
    submit: () => {
      void submitForm();
    },
    focusConfirm: () => {
      setFocus('confirmPassword');
    },
    isSubmitting: save.isPending,
    errorMessage: error && !error.hasFieldErrors ? error.message : null,
    goBack: () => {
      cancelPendingPasswordChange();
      if (router.canGoBack()) router.back();
      else router.replace('/login');
    },
  };
}
