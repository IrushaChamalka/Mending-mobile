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
import { maskedAccountNumber } from '../domain/profileRules';
import { profileRepository } from '../data/profileRepository';
import { profileKeys } from '../data/queryKeys';

import { useProfileQuery } from './useProfileQuery';

export interface BankDetailsViewModel {
  control: Control<BankDetailsFormValues>;
  /** Placeholder of the account number: "Leave blank to keep •••• 4567" when one is on file. */
  accountNumberPlaceholder: string;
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

/**
 * Bank details (backend dev: PATCH /employee/profile with the bank fields). The saved account
 * number is never shown or held: the form starts with it blank, and a blank number keeps it.
 */
export function useBankDetailsViewModel(): BankDetailsViewModel {
  const user = useSessionUser();
  const queryClient = useQueryClient();
  const profile = useProfileQuery().data ?? null;
  const syncPill = useSyncPill();
  const savedLast4 = profile?.accountNumberLast4 ?? null;

  const { control, handleSubmit, setError, setFocus, reset } = useForm<BankDetailsFormValues>({
    resolver: zodResolver(bankDetailsFormSchema(savedLast4 !== null)),
    defaultValues: {
      bank: profile?.bank ?? '',
      branch: profile?.branch ?? '',
      accHolder: profile?.accHolder ?? '',
      accNumber: '',
    },
  });

  useEffect(() => {
    if (!profile) return;
    reset({
      bank: profile.bank ?? '',
      branch: profile.branch ?? '',
      accHolder: profile.accHolder ?? '',
      accNumber: '',
    });
  }, [profile, reset]);

  const save = useMutation({
    mutationFn: (values: BankDetailsFormValues) => {
      const accNumber = values.accNumber.replace(/[\s-]/g, '');
      return profileRepository.updateProfile({
        bank: values.bank.trim(),
        branch: values.branch.trim(),
        accHolder: values.accHolder.trim(),
        ...(accNumber ? { accNumber } : {}),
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
    accountNumberPlaceholder: savedLast4
      ? `Leave blank to keep ${maskedAccountNumber(savedLast4)}`
      : 'Enter account number',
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
