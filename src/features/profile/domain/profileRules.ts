import type { UserRole } from '@/features/auth';

import type { Profile, Team } from '../types';

const ROLE_LABELS: Readonly<Record<UserRole, string>> = {
  EMPLOYEE: 'Employee',
  SUPERVISOR: 'Supervisor',
  ADMIN: 'Admin',
  SUPERADMIN: 'Super admin',
};

export function roleLabel(role: UserRole): string {
  return ROLE_LABELS[role];
}

/** Work that exists only on this phone and that signing out would delete. */
export interface UnsentWork {
  /** Queued, uploading or failed submissions. */
  submissions: number;
  /** Accepts made offline that have not reached the server. */
  accepts: number;
}

function countOf(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * The warning shown before signing out (brief §13), or null when nothing would be lost. Sign-out
 * deletes the user's queued submissions and clears the cache that holds offline accepts.
 */
export function signOutWarning(work: UnsentWork): string | null {
  const parts: string[] = [];
  if (work.submissions > 0) parts.push(countOf(work.submissions, 'submission', 'submissions'));
  if (work.accepts > 0) parts.push(countOf(work.accepts, 'task acceptance', 'task acceptances'));
  if (parts.length === 0) return null;
  const isOne = work.submissions + work.accepts === 1;
  return `${parts.join(' and ')} ${isOne ? "hasn't" : "haven't"} reached the server yet. Signing out now deletes ${isOne ? 'it' : 'them'} from this phone.`;
}

/** The values backend dev accepts for `gender` (UpdateOwnProfileDto). */
export const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;
export type Gender = (typeof GENDERS)[number];

export const GENDER_LABELS: Readonly<Record<Gender, string>> = {
  MALE: 'Male',
  FEMALE: 'Female',
  OTHER: 'Other',
};

/** The stored gender ("Male", "MALE", "M"…, as an admin typed it) as one of GENDERS, or null. */
export function toGender(value: string | null): Gender | null {
  const normalized = value?.trim().toUpperCase();
  if (normalized === 'M') return 'MALE';
  if (normalized === 'F') return 'FEMALE';
  return GENDERS.find((gender) => gender === normalized) ?? null;
}

/** "Male", or the stored text when it is not one of the known values. */
export function genderLabel(value: string | null): string | null {
  const gender = toGender(value);
  return gender ? GENDER_LABELS[gender] : value;
}

/** The last 4 digits of an account number, or null when it has none. */
export function accountNumberLast4(accountNumber: string | null | undefined): string | null {
  const digits = accountNumber?.replace(/\D/g, '') ?? '';
  return digits.length > 0 ? digits.slice(-4) : null;
}

/** "•••• 4567". */
export function maskedAccountNumber(last4: string): string {
  return `•••• ${last4}`;
}

/**
 * True when the bank, branch, holder and account number are all on file. Until then the app asks
 * for them once per sign-in: payouts go to this account.
 */
export function hasCompleteBankDetails(profile: Profile | null | undefined): boolean {
  if (!profile) return false;
  return Boolean(profile.bank && profile.branch && profile.accHolder && profile.accountNumberLast4);
}

/** "Commercial Bank •••• 4567", or null when the bank details are incomplete. */
export function bankSummary(profile: Profile | null | undefined): string | null {
  if (!profile || !hasCompleteBankDetails(profile) || !profile.accountNumberLast4) return null;
  return `${profile.bank ?? ''} ${maskedAccountNumber(profile.accountNumberLast4)}`.trim();
}

/** "Team A, Team B" and their distinct supervisors' names, or null for either when unknown. */
export function teamSummary(teams: readonly Team[]): {
  team: string | null;
  supervisor: string | null;
} {
  const names = teams.map((team) => team.name);
  const supervisors = [
    ...new Set(teams.map((team) => team.supervisorName).filter((name) => name !== null)),
  ];
  return {
    team: names.length > 0 ? names.join(', ') : null,
    supervisor: supervisors.length > 0 ? supervisors.join(', ') : null,
  };
}
