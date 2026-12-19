import { router } from 'expo-router';
import { useState } from 'react';

import { endSession, useSessionUser } from '@/features/auth';
import {
  discardUploadsOf,
  useSyncPill,
  useUploadSummary,
  type SyncPillState,
} from '@/features/submission';
import { usePendingAcceptCount } from '@/features/tasks';
import { appVersionLabel } from '@/shared/config/appInfo';
import { features } from '@/shared/config/features';
import { formatPhoneNumber } from '@/shared/utils/phone';

import {
  bankSummary,
  genderLabel,
  hasCompleteBankDetails,
  roleLabel,
  signOutWarning,
  teamSummary,
} from '../domain/profileRules';

import { useProfileQuery } from './useProfileQuery';
import { useTeamsQuery } from './useTeamsQuery';

const NOT_AVAILABLE = 'Not available';
const NOT_SET = 'Not set';
const SIGN_OUT_NOW_SAFE = 'Everything has reached the server now. You can sign out safely.';

export interface ProfileViewModel {
  name: string;
  roleLabel: string;
  imageUrl: string | null;
  employeeId: string;
  phone: string;
  age: string;
  gender: string;
  email: string;
  nic: string;
  /** The employee's teams (E 6.1 Team), or null to leave the row out. */
  team: string | null;
  /** Their teams' supervisors (E 6.1 Supervisor), or null to leave the row out. */
  supervisor: string | null;
  /** "Commercial Bank •••• 4567", or "Not added" when incomplete. */
  bankSummary: string;
  hasBankDetails: boolean;
  /** "StitchFlow 1.0.0 (504832)", under the sign-out button. */
  appVersion: string;
  syncPill: SyncPillState;
  /** The confirmation is open: unsent work would be deleted by signing out. */
  isConfirmingSignOut: boolean;
  signOutMessage: string;
  isSigningOut: boolean;
  openSyncCenter: () => void;
  openEditProfile: () => void;
  openBankDetails: () => void;
  /** Opens the camera for a new profile photo, or null while the upload is off (`features`). */
  openPhotoCapture: (() => void) | null;
  openChangePassword: () => void;
  /** Signs out at once, or first asks when unsent work would be lost (brief §13). */
  signOut: () => void;
  confirmSignOut: () => void;
  cancelSignOut: () => void;
}

/**
 * Profile (E 6.1): who is signed in, personal details, bank details, change password and sign-out.
 * Signing out discards the user's own queued submissions, then ends the session, which deletes
 * the token and clears the query cache in memory and on disk.
 */
export function useProfileViewModel(): ProfileViewModel {
  const user = useSessionUser();
  const profile = useProfileQuery().data ?? null;
  const teams = useTeamsQuery().data ?? [];
  const summary = useUploadSummary();
  const syncPill = useSyncPill();
  const pendingAccepts = usePendingAcceptCount();
  const [isConfirmingSignOut, setIsConfirmingSignOut] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const warning = signOutWarning({
    submissions: summary.pendingCount + summary.failedCount,
    accepts: pendingAccepts,
  });

  const finishSignOut = async (): Promise<void> => {
    setIsConfirmingSignOut(false);
    setIsSigningOut(true);
    if (user) discardUploadsOf(user.id);
    await endSession('signedOut');
  };

  const phone = profile?.phone ?? user?.phone ?? null;
  const employeeId = profile?.employeeId ?? user?.employeeId ?? null;
  const membership = teamSummary(teams);

  return {
    name: profile?.name ?? employeeId ?? 'Your profile',
    roleLabel: user ? roleLabel(user.role) : '',
    imageUrl: profile?.imageUrl ?? null,
    employeeId: employeeId ?? NOT_AVAILABLE,
    phone: phone ? formatPhoneNumber(phone) : NOT_AVAILABLE,
    age: profile?.age ? String(profile.age) : NOT_SET,
    gender: genderLabel(profile?.gender ?? null) ?? NOT_SET,
    email: profile?.email ?? NOT_SET,
    nic: profile?.nic ?? NOT_SET,
    team: membership.team,
    supervisor: membership.supervisor,
    bankSummary: bankSummary(profile) ?? 'Not added',
    hasBankDetails: hasCompleteBankDetails(profile),
    appVersion: appVersionLabel(),
    syncPill,
    isConfirmingSignOut,
    signOutMessage: warning ?? SIGN_OUT_NOW_SAFE,
    isSigningOut,
    openSyncCenter: () => {
      router.push('/sync');
    },
    openEditProfile: () => {
      router.push('/profile/edit');
    },
    openBankDetails: () => {
      router.push('/profile/bank-details');
    },
    openPhotoCapture: features.profilePhotoUpload
      ? () => {
          router.push('/profile-photo');
        }
      : null,
    openChangePassword: () => {
      router.push('/profile/change-password');
    },
    signOut: () => {
      if (isSigningOut) return;
      if (warning) setIsConfirmingSignOut(true);
      else void finishSignOut();
    },
    confirmSignOut: () => {
      if (!isSigningOut) void finishSignOut();
    },
    cancelSignOut: () => {
      setIsConfirmingSignOut(false);
    },
  };
}
