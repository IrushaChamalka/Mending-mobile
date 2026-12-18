import { endpoints } from '@/shared/api/endpoints';
import { httpClient } from '@/shared/api/httpClient';

import {
  changePasswordCredentialErrorMap,
  changePasswordFieldErrorMap,
  updateProfileFieldErrorMap,
  type ChangePasswordRequestDto,
  type UpdateProfileRequestDto,
} from '../data/dto';

/** Raw profile calls. Each resolves to the response's `data` payload, which the data layer validates. */
export interface ProfileApi {
  /** GET /api/v1/employee/profile (EMPLOYEE only). */
  getEmployeeProfile(): Promise<unknown>;
  /** GET /api/v1/supervisor/profile (SUPERVISOR only). */
  getSupervisorProfile(): Promise<unknown>;
  /** PATCH /api/v1/employee/profile (EMPLOYEE only): personal and bank details, never the phone. */
  updateEmployeeProfile(request: UpdateProfileRequestDto): Promise<unknown>;
  /** GET /api/v1/employee/groups (EMPLOYEE only): the employee's teams and their supervisors. */
  getEmployeeGroups(): Promise<unknown>;
  /** POST /api/v1/storage/profile-picture, multipart `file`: the user's own picture. */
  uploadProfilePicture(photo: ProfilePhotoFile): Promise<unknown>;
  /** POST /api/v1/auth/change-password (any signed-in role). */
  changePassword(request: ChangePasswordRequestDto): Promise<unknown>;
}

/** A compressed JPEG on the device, as React Native's FormData takes it. */
export interface ProfilePhotoFile {
  uri: string;
  name: string;
  type: 'image/jpeg';
}

export const httpProfileApi: ProfileApi = {
  getEmployeeProfile: () => httpClient.get(endpoints.profile.employee),
  getEmployeeGroups: () => httpClient.get(endpoints.profile.groups),
  uploadProfilePicture: (photo) => {
    const form = new FormData();
    // React Native's FormData takes a { uri, name, type } descriptor; the DOM typings only know Blob.
    form.append('file', photo as unknown as Blob);
    return httpClient.postMultipart(endpoints.profile.picture, form);
  },
  getSupervisorProfile: () => httpClient.get(endpoints.profile.supervisor),
  updateEmployeeProfile: (request) =>
    httpClient.patch(endpoints.profile.employee, request, {
      fieldErrorMap: updateProfileFieldErrorMap,
    }),
  changePassword: (request) =>
    httpClient.post(endpoints.auth.changePassword, request, {
      fieldErrorMap: changePasswordFieldErrorMap,
      credentialErrorMap: changePasswordCredentialErrorMap,
    }),
};
