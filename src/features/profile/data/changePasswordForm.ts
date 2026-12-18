import { z } from 'zod';

import { newPasswordRuleError } from '@/shared/utils/passwordStrength';

/**
 * Change password (E 1.6 form inside the app, plus the current password). Mirrors ChangePasswordDto
 * (API_CONTRACT §4.2): the current password, and a new one that meets the backend's rules
 * (newPasswordRuleError) and differs from it, typed twice.
 */
export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, { error: 'Enter your current password.' }),
    newPassword: z
      .string()
      .min(1, { error: 'Enter a new password.' })
      .superRefine((value, context) => {
        const error = value.length === 0 ? null : newPasswordRuleError(value);
        if (error !== null) context.addIssue({ code: 'custom', message: error });
      }),
    confirmPassword: z.string().min(1, { error: 'Confirm your new password.' }),
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    error: 'Choose a password different from your current one.',
    path: ['newPassword'],
  })
  .refine((values) => values.confirmPassword === values.newPassword, {
    error: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordFormSchema>;
