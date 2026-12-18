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

/**
 * Body of PATCH /api/v1/employee/profile (backend dev UpdateOwnProfileDto). `phone` and `password`
 * are not accepted (400). Blank strings and a null age clear the stored value.
 */
export interface UpdateProfileRequestDto {
  name?: string;
  age?: number | null;
  /** MALE | FEMALE | OTHER, or '' to clear. */
  gender?: string;
  email?: string;
  nic?: string;
  /** An http(s) URL or /uploads path, at most 500 characters. */
  imageUrl?: string;
  bank?: string;
  branch?: string;
  accHolder?: string;
  accNumber?: string;
}

/** `data` of PATCH /api/v1/employee/profile: the interceptor lifts the message out of `{ message, user }`. */
export const updateProfileResponseSchema = z.object({
  user: profileDtoSchema,
});

/** UpdateOwnProfileDto messages start with the field name ("name must be at most…"). */
export const updateProfileFieldErrorMap: FieldErrorMap = {
  'name ': 'name',
  // EmployeeService: "Name cannot be empty".
  'Name ': 'name',
  'age ': 'age',
  'gender ': 'gender',
  'email ': 'email',
  'nic ': 'nic',
  'bank ': 'bank',
  'branch ': 'branch',
  'accHolder ': 'accHolder',
  'accNumber ': 'accNumber',
};

/**
 * One group of GET /api/v1/employee/groups `groups` (backend dev getAssignedGroups): a team the
 * employee belongs to and its supervisor. The payload also carries the team's group tasks and
 * reports, which the app does not use.
 */
export const employeeGroupSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  isActive: z.boolean().optional(),
  supervisor: z.object({ id: z.string(), name: z.string().nullish() }).nullish(),
});

/** `data` of GET /api/v1/employee/groups. Groups are validated one by one with parseItems. */
export const employeeGroupsResponseSchema = z.object({
  count: z.number().optional(),
  groups: z.array(z.unknown()),
});

export type EmployeeGroupDto = z.infer<typeof employeeGroupSchema>;

/**
 * `data` of POST /api/v1/storage/profile-picture: the upload result (the interceptor unwraps the
 * handler's own `data`). The URL is pre-signed on a private bucket; the profile is refetched for it.
 */
export const profilePictureResponseSchema = z.object({
  url: z.string().min(1),
});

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
