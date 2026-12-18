import { z } from 'zod';

import { GENDERS } from '../domain/profileRules';

/** Backend dev UpdateOwnProfileDto limits. */
const MIN_AGE = 16;
const MAX_AGE = 100;
const NAME_MAX = 120;
const NIC_MAX = 30;
const EMAIL_MAX = 160;
const BANK_TEXT_MAX = 120;
const ACCOUNT_NUMBER_MAX = 40;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Personal details form (PATCH /employee/profile). Mirrors UpdateOwnProfileDto; the mobile number
 * is not part of it, because the backend refuses to change it. Blank optional fields clear the
 * stored value.
 */
export const editProfileFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter your full name.')
    .max(NAME_MAX, `Use at most ${NAME_MAX} characters.`),
  age: z
    .string()
    .trim()
    .refine((value) => {
      if (!value) return true;
      if (!/^\d+$/.test(value)) return false;
      const num = Number(value);
      return num >= MIN_AGE && num <= MAX_AGE;
    }, `Age must be a whole number between ${MIN_AGE} and ${MAX_AGE}.`),
  /** '' when not set. */
  gender: z.enum(['', ...GENDERS]),
  email: z
    .string()
    .trim()
    .max(EMAIL_MAX, `Use at most ${EMAIL_MAX} characters.`)
    .refine((value) => !value || EMAIL_PATTERN.test(value), 'Enter a valid email address.'),
  nic: z.string().trim().max(NIC_MAX, `Use at most ${NIC_MAX} characters.`),
});

export type EditProfileFormValues = z.infer<typeof editProfileFormSchema>;

const bankText = (missing: string): z.ZodString =>
  z.string().trim().min(1, missing).max(BANK_TEXT_MAX, `Use at most ${BANK_TEXT_MAX} characters.`);

const bankDetailsBaseSchema = z.object({
  bank: bankText('Enter your bank name.'),
  branch: bankText('Enter your branch name.'),
  accHolder: bankText('Enter the account holder name.'),
  accNumber: z
    .string()
    .trim()
    .max(ACCOUNT_NUMBER_MAX, `Use at most ${ACCOUNT_NUMBER_MAX} characters.`)
    .refine((value) => /^[\d\s-]*$/.test(value), 'Use digits only.'),
});

/**
 * Bank details form. The app never holds the saved account number (only its last 4 digits), so
 * when one is on file the number may be left blank to keep it.
 */
export function bankDetailsFormSchema(
  hasSavedAccountNumber: boolean,
): typeof bankDetailsBaseSchema {
  return bankDetailsBaseSchema.superRefine((values, context) => {
    if (!hasSavedAccountNumber && values.accNumber.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['accNumber'],
        message: 'Enter your account number.',
      });
    }
  });
}

export type BankDetailsFormValues = z.infer<typeof bankDetailsBaseSchema>;
