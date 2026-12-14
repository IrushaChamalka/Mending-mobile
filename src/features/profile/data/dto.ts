import { z } from 'zod';

import type { FieldErrorMap } from '@/shared/api/apiError';

/**
 * `data` of GET /api/v1/employee/profile and /supervisor/profile (API_CONTRACT §4).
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
  nic: z.string().nullish(),
  bank: z.string().nullish(),
  branch: z.string().nullish(),
  accHolder: z.string().nullish(),
  accNumber: z.string().nullish(),
});

export type ProfileDto = z.infer<typeof profileDtoSchema>;

/** Body of PATCH /api/v1/employee/profile and /supervisor/profile (mobile number excluded). */
export interface UpdateProfileRequestDto {
  name?: string;
  age?: number;
  gender?: string;
  email?: string;
  nic?: string;
  bank?: string;
  branch?: string;
  accHolder?: string;
  accNumber?: string;
}

/** `data` of PATCH /api/v1/employee/profile and /supervisor/profile. */
export const updateProfileResponseSchema = z.object({
  user: profileDtoSchema,
});

export const updateProfileFieldErrorMap: FieldErrorMap = {
  'name ': 'name',
  'age ': 'age',
  'gender ': 'gender',
  'email ': 'email',
  'nic ': 'nic',
  'bank ': 'bank',
  'branch ': 'branch',
  'accHolder ': 'accHolder',
  'accNumber ': 'accNumber',
};

/** Body of POST /api/v1/auth/change-password (backend ChangePasswordDto). */
export interface ChangePasswordRequestDto {
  currentPassword: string;
  /** At least 8 characters, different from the current one. */
  newPassword: string;
}

/**
 * `data` of POST /api/v1/auth/change-password. Since backend 83d287c it carries a fresh 7-day token
 * (`{ accessToken, tokenType, expiresIn, mustChangePassword: false }`; the interceptor lifts the
 * message out). Before that, `data` was null, which is still accepted.
 */
export const changePasswordResponseSchema = z
  .object({
    accessToken: z.string().min(1).optional(),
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
