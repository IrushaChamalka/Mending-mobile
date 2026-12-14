import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { useForm, type Control } from 'react-hook-form';
import Toast from 'react-native-toast-message';

import { useSessionUser } from '@/features/auth';
import { useSyncPill, type SyncPillState } from '@/features/submission';
import { toApiError } from '@/shared/api/apiError';

import { bankDetailsFormSchema, type BankDetailsFormValues } from '../data/profileForms';
import { profileRepository } from '../data/profileRepository';
import { profileKeys } from '../data/queryKeys';

import { useProfileQuery } from './useProfileQuery';

export interface BankDetailsViewModel {
  control: Control<BankDetailsFormValues>;
  submit: () => void;
  focusBranch: () => void;
  focusAccHolder: () => void;
  focusAccNumber: () => void;
  isSubmitting: boolean;
  errorMessage: string | null;
  syncPill: SyncPillState;
  openSyncCenter: () => void;
  goBack: () => void;
}

const BANK_FIELDS: readonly (keyof BankDetailsFormValues)[] = [
  'bank',
  'branch',
  'accHolder',
  'accNumber',
];

function isBankField(field: string): field is keyof BankDetailsFormValues {
  return (BANK_FIELDS as readonly string[]).includes(field);
}

function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/profile');
}

export function useBankDetailsViewModel(): BankDetailsViewModel {
  const user = useSessionUser();
  const queryClient = useQueryClient();
  const profile = useProfileQuery().data ?? null;
  const syncPill = useSyncPill();

  const { control, handleSubmit, setError, setFocus, reset } = useForm<BankDetailsFormValues>({
    resolver: zodResolver(bankDetailsFormSchema),
    defaultValues: {
      bank: profile?.bank ?? '',
      branch: profile?.branch ?? '',
      accHolder: profile?.accHolder ?? '',
      accNumber: profile?.accNumber ?? '',
    },
  });

  useEffect(() => {
    if (!profile) return;
    reset({
      bank: profile.bank ?? '',
      branch: profile.branch ?? '',
      accHolder: profile.accHolder ?? '',
      accNumber: profile.accNumber ?? '',
    });
  }, [profile, reset]);

  const save = useMutation({
    mutationFn: (values: BankDetailsFormValues) => {
      if (!user) throw new Error('Not signed in');
      return profileRepository.updateProfile(user.role, {
        bank: values.bank.trim(),
        branch: values.branch.trim(),
        accHolder: values.accHolder.trim(),
        accNumber: values.accNumber.trim(),
      });
    },
    networkMode: 'always',
    onSuccess: (updatedProfile) => {
      if (user) {
        queryClient.setQueryData(profileKeys.me(user.id), updatedProfile);
      }
      Toast.show({ type: 'success', text1: 'Bank details saved.' });
      goBack();
    },
    onError: (error) => {
      for (const [field, message] of Object.entries(toApiError(error).fieldErrors)) {
        if (isBankField(field)) setError(field, { type: 'server', message });
      }
    },
  });

  const submitForm = handleSubmit((values) => {
    if (!save.isPending) save.mutate(values);
  });
  const error = save.error ? toApiError(save.error) : null;

  return {
    control,
    submit: () => {
      void submitForm();
    },
    focusBranch: () => {
      setFocus('branch');
    },
    focusAccHolder: () => {
      setFocus('accHolder');
    },
    focusAccNumber: () => {
      setFocus('accNumber');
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
