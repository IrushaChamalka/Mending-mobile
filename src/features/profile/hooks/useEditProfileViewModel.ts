import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { useForm, type Control } from 'react-hook-form';
import Toast from 'react-native-toast-message';

import { useSessionUser } from '@/features/auth';
import { useSyncPill, type SyncPillState } from '@/features/submission';
import { toApiError } from '@/shared/api/apiError';
import { formatPhoneNumber } from '@/shared/utils/phone';

import { editProfileFormSchema, type EditProfileFormValues } from '../data/profileForms';
import { profileRepository } from '../data/profileRepository';
import { profileKeys } from '../data/queryKeys';
import { GENDER_LABELS, GENDERS, toGender, type Gender } from '../domain/profileRules';
import type { UpdateProfileInput } from '../types';

import { useProfileQuery } from './useProfileQuery';

export interface EditProfileViewModel {
  control: Control<EditProfileFormValues>;
  genderOptions: readonly { value: Gender; label: string }[];
  /** Formatted mobile number shown read-only; users cannot edit it. */
  phoneDisplay: string;
  submit: () => void;
  focusAge: () => void;
  focusEmail: () => void;
  focusNic: () => void;
  isSubmitting: boolean;
  errorMessage: string | null;
  syncPill: SyncPillState;
  openSyncCenter: () => void;
  goBack: () => void;
}

const EDITABLE_FIELDS: readonly (keyof EditProfileFormValues)[] = [
  'name',
  'age',
  'gender',
  'email',
  'nic',
];

function isEditableField(field: string): field is keyof EditProfileFormValues {
  return (EDITABLE_FIELDS as readonly string[]).includes(field);
}

function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/profile');
}

export function useEditProfileViewModel(): EditProfileViewModel {
  const user = useSessionUser();
  const queryClient = useQueryClient();
  const profile = useProfileQuery().data ?? null;
  const syncPill = useSyncPill();

  const { control, handleSubmit, setError, setFocus, reset } = useForm<EditProfileFormValues>({
    resolver: zodResolver(editProfileFormSchema),
    defaultValues: {
      name: profile?.name ?? '',
      age: profile?.age ? String(profile.age) : '',
      gender: toGender(profile?.gender ?? null) ?? '',
      email: profile?.email ?? '',
      nic: profile?.nic ?? '',
    },
  });

  useEffect(() => {
    if (!profile) return;
    reset({
      name: profile.name ?? '',
      age: profile.age ? String(profile.age) : '',
      gender: toGender(profile.gender) ?? '',
      email: profile.email ?? '',
      nic: profile.nic ?? '',
    });
  }, [profile, reset]);

  const save = useMutation({
    mutationFn: (values: EditProfileFormValues) => {
      const age = values.age.trim();
      const payload: UpdateProfileInput = {
        name: values.name.trim(),
        // Blank clears: the backend stores '' as null, and accepts a null age.
        age: age ? Number(age) : null,
        gender: values.gender,
        email: values.email.trim(),
        nic: values.nic.trim(),
      };
      return profileRepository.updateProfile(payload);
    },
    networkMode: 'always',
    onSuccess: (updatedProfile) => {
      if (user) {
        queryClient.setQueryData(profileKeys.me(user.id), updatedProfile);
      }
      Toast.show({ type: 'success', text1: 'Profile updated.' });
      goBack();
    },
    onError: (error) => {
      for (const [field, message] of Object.entries(toApiError(error).fieldErrors)) {
        if (isEditableField(field)) setError(field, { type: 'server', message });
      }
    },
  });

  const submitForm = handleSubmit((values) => {
    if (!save.isPending) save.mutate(values);
  });
  const error = save.error ? toApiError(save.error) : null;
  const rawPhone = profile?.phone ?? user?.phone ?? null;

  return {
    control,
    genderOptions: GENDERS.map((value) => ({ value, label: GENDER_LABELS[value] })),
    phoneDisplay: rawPhone ? formatPhoneNumber(rawPhone) : 'Not available',
    submit: () => {
      void submitForm();
    },
    focusAge: () => {
      setFocus('age');
    },
    focusEmail: () => {
      setFocus('email');
    },
    focusNic: () => {
      setFocus('nic');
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
