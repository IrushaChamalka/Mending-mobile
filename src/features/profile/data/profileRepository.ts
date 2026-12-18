import type { SessionTokens, UserRole } from '@/features/auth';
import { endpoints } from '@/shared/api/endpoints';
import { parseResponse } from '@/shared/api/parseResponse';

import { profileApi } from '../api';
import type { Profile } from '../types';

import { changePasswordResponseSchema, profileDtoSchema } from './dto';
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
   * Sets a new password after checking the current one (POST /auth/change-password, API_CONTRACT
   * §4.2). Resolves to the new session's tokens the backend returns, or null when it sends none.
   * Rejects with ApiError; a wrong current password lands on `currentPassword`.
   */
  async changePassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<SessionTokens | null> {
    const payload = await profileApi.changePassword({ currentPassword, newPassword });
    const response = parseResponse(
      changePasswordResponseSchema,
      payload,
      endpoints.auth.changePassword,
    );
    if (!response?.accessToken) return null;
    return { accessToken: response.accessToken, refreshToken: response.refreshToken ?? null };
  },
};
