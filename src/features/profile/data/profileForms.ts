import { z } from 'zod';

const MIN_AGE = 16;
const MAX_AGE = 100;

/** Personal details form schema. Mobile number is intentionally excluded (immutable). */
export const editProfileFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter your full name.'),
  age: z
    .string()
    .trim()
    .refine((value) => {
      if (!value) return true;
      if (!/^\d+$/.test(value)) return false;
      const num = Number(value);
      return Number.isInteger(num) && num >= MIN_AGE && num <= MAX_AGE;
    }, `Age must be a whole number between ${MIN_AGE} and ${MAX_AGE}.`),
  gender: z.string().trim(),
  email: z
    .string()
    .trim()
    .refine(
      (value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      'Enter a valid email address.',
    ),
  nic: z.string().trim(),
});

export type EditProfileFormValues = z.infer<typeof editProfileFormSchema>;

/** Bank details form schema: all four fields are required to complete payout setup. */
export const bankDetailsFormSchema = z.object({
  bank: z.string().trim().min(1, 'Enter your bank name.'),
  branch: z.string().trim().min(1, 'Enter your branch name.'),
  accHolder: z.string().trim().min(1, 'Enter the account holder name.'),
  accNumber: z.string().trim().min(1, 'Enter your account number.'),
});

export type BankDetailsFormValues = z.infer<typeof bankDetailsFormSchema>;
