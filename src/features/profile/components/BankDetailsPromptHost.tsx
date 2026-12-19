import { router, usePathname } from 'expo-router';
import type { JSX } from 'react';

import { useBankPromptDismissed, useDismissBankPrompt, useSessionUser } from '@/features/auth';

import { hasCompleteBankDetails } from '../domain/profileRules';
import { useProfileQuery } from '../hooks/useProfileQuery';

import { BankDetailsPromptModal } from './BankDetailsPromptModal';

/**
 * Watches the signed-in user's profile and shows the top bank-details dialog on every login
 * whenever bank details are missing, unless dismissed for the current session or already on the
 * bank-details screen.
 */
export function BankDetailsPromptHost(): JSX.Element | null {
  const user = useSessionUser();
  const pathname = usePathname();
  const dismissed = useBankPromptDismissed();
  const dismiss = useDismissBankPrompt();
  const { data: profile, isSuccess } = useProfileQuery();

  const isStaff = user?.role === 'EMPLOYEE' || user?.role === 'SUPERVISOR';
  const onBankDetailsScreen = pathname.endsWith('/profile/bank-details');
  const visible =
    isStaff &&
    isSuccess &&
    profile !== null &&
    !hasCompleteBankDetails(profile) &&
    !dismissed &&
    !onBankDetailsScreen;

  if (!visible) return null;

  return (
    <BankDetailsPromptModal
      visible
      onClose={dismiss}
      onUpdate={() => {
        dismiss();
        // withAnchor puts the Profile screen beneath, so back (and the tab) leads there, not out of the tab.
        router.push('/profile/bank-details', { withAnchor: true });
      }}
    />
  );
}
