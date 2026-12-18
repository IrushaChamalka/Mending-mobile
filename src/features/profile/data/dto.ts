import { z } from 'zod';

import type { FieldErrorMap } from '@/shared/api/apiError';

/**
 * `data` of GET /api/v1/employee/profile and /supervisor/profile (API_CONTRACT §4). Only the fields
 * the app shows are validated; the rest of the user record (NIC, createdBy…) is ignored.
 */
export const profileDtoSchema = z.object({
  id: z.string().min(1),
  userId: z.string().nullish(),
  name: z.string().nullish(),
  phone: z.string().nullish(),
  imageUrl: z.string().nullish(),
  age: z.number().nullish(),
  gender: z.string().nullish(),
  email: z.string().nullish(),
});

export type ProfileDto = z.infer<typeof profileDtoSchema>;

/** Body of POST /api/v1/auth/change-password (backend ChangePasswordDto). */
export interface ChangePasswordRequestDto {
  currentPassword: string;
  /** At least 8 characters, different from the current one. */
  newPassword: string;
}

/**
 * `data` of POST /api/v1/auth/change-password (the interceptor lifts the message out). Backend dev
 * revokes every session of the user and returns a new one: `{ accessToken, refreshToken,
 * tokenType, expiresIn, mustChangePassword: false, user }`. 83d287c sent the access token only, and
 * earlier builds `null`; both are still accepted.
 */
export const changePasswordResponseSchema = z
  .object({
    accessToken: z.string().min(1).optional(),
    refreshToken: z.string().min(1).optional(),
    tokenType: z.string().optional(),
    expiresIn: z.string().optional(),
    mustChangePassword: z.boolean().optional(),
  })
  .nullable();

/** ChangePasswordDto validation messages mapped to the change-password form fields. */
export const changePasswordFieldErrorMap: FieldErrorMap = {
  'Current password': 'currentPassword',
  'New password': 'newPassword',
};

/**
 * A wrong current password comes back as 401 and a reused one as 403 (API_CONTRACT Gap 31). Both
 * are the user's typing, not the session, so they land on the form instead of signing them out.
 */
export const changePasswordCredentialErrorMap: FieldErrorMap = {
  'Current password does not match': 'currentPassword',
  'New password must be different': 'newPassword',
};
