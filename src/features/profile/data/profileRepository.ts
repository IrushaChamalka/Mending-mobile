import type { UserRole } from '@/features/auth';
import { ApiError } from '@/shared/api/apiError';
import { endpoints } from '@/shared/api/endpoints';
import { parseResponse } from '@/shared/api/parseResponse';

import { profileApi } from '../api';
import type { Profile, UpdateProfileInput } from '../types';

import { changePasswordResponseSchema, profileDtoSchema, updateProfileResponseSchema } from './dto';
import { toProfile } from './profileMapper';

export const profileRepository = {
  /**
   * The signed-in user's profile from the endpoint for their role. There is no role-agnostic
   * "me" endpoint (API_CONTRACT Gap 3); admin accounts resolve to null and the app shows the
   * details from their session instead.
   */
  async fetchProfile(role: UserRole): Promise<Profile | null> {
    if (role === 'EMPLOYEE') {
      const payload = await profileApi.getEmployeeProfile();
      return toProfile(parseResponse(profileDtoSchema, payload, endpoints.profile.employee));
    }
    if (role === 'SUPERVISOR') {
      const payload = await profileApi.getSupervisorProfile();
      return toProfile(parseResponse(profileDtoSchema, payload, endpoints.profile.supervisor));
    }
    return null;
  },

  /**
   * Updates editable personal or bank details (PATCH /employee/profile or /supervisor/profile).
   * Mobile number is never sent or editable.
   */
  async updateProfile(role: UserRole, input: UpdateProfileInput): Promise<Profile> {
    if (role === 'EMPLOYEE') {
      const payload = await profileApi.updateEmployeeProfile(input);
      const parsed = parseResponse(
        updateProfileResponseSchema,
        payload,
        endpoints.profile.employee,
      );
      return toProfile(parsed.user);
    }
    if (role === 'SUPERVISOR') {
      const payload = await profileApi.updateSupervisorProfile(input);
      const parsed = parseResponse(
        updateProfileResponseSchema,
        payload,
        endpoints.profile.supervisor,
      );
      return toProfile(parsed.user);
    }
    throw new ApiError({
      type: 'forbidden',
      message: 'Profile updates are only available for employee and supervisor accounts.',
      retryable: false,
    });
  },

  /**
   * Sets a new password after checking the current one (POST /auth/change-password, API_CONTRACT
   * §4.2). Resolves to the fresh access token the backend returns, or null when it sends none.
   * Rejects with ApiError; a wrong current password lands on `currentPassword`.
   */
  async changePassword(currentPassword: string, newPassword: string): Promise<string | null> {
    const payload = await profileApi.changePassword({ currentPassword, newPassword });
    const response = parseResponse(
      changePasswordResponseSchema,
      payload,
      endpoints.auth.changePassword,
    );
    return response?.accessToken ?? null;
  },
};
