import type { SessionTokens, UserRole } from '@/features/auth';
import { endpoints } from '@/shared/api/endpoints';
import { parseItems, parseResponse } from '@/shared/api/parseResponse';

import { profileApi } from '../api';
import type { ProfilePhotoFile } from '../api/profileApi';
import type { Profile, Team, UpdateProfileInput } from '../types';

import {
  changePasswordResponseSchema,
  employeeGroupSchema,
  employeeGroupsResponseSchema,
  profileDtoSchema,
  profilePictureResponseSchema,
  updateProfileResponseSchema,
} from './dto';
import { toProfile, toTeam } from './profileMapper';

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
   * Saves the employee's own details (PATCH /employee/profile, backend dev UpdateOwnProfileDto):
   * personal and bank details. The mobile number is never sent: the backend refuses it.
   * Resolves to the updated profile. Rejects with ApiError, field errors mapped to the form.
   */
  async updateProfile(input: UpdateProfileInput): Promise<Profile> {
    const url = endpoints.profile.employee;
    const parsed = parseResponse(
      updateProfileResponseSchema,
      await profileApi.updateEmployeeProfile(input),
      url,
    );
    return toProfile(parsed.user);
  },

  /** The employee's active teams and their supervisors (GET /employee/groups). */
  async fetchTeams(): Promise<Team[]> {
    const url = endpoints.profile.groups;
    const response = parseResponse(
      employeeGroupsResponseSchema,
      await profileApi.getEmployeeGroups(),
      url,
    );
    return parseItems(employeeGroupSchema, response.groups, url)
      .filter((group) => group.isActive !== false)
      .map(toTeam);
  },

  /**
   * Replaces the user's profile picture (POST /storage/profile-picture). The backend saves it on
   * the profile; the caller refetches the profile for its (signed) URL.
   */
  async uploadProfilePicture(photoUri: string): Promise<void> {
    const photo: ProfilePhotoFile = {
      uri: photoUri,
      name: 'profile-photo.jpg',
      type: 'image/jpeg',
    };
    parseResponse(
      profilePictureResponseSchema,
      await profileApi.uploadProfilePicture(photo),
      endpoints.profile.picture,
    );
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
