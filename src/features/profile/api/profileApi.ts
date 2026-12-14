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
  /** PATCH /api/v1/employee/profile (EMPLOYEE only). */
  updateEmployeeProfile(request: UpdateProfileRequestDto): Promise<unknown>;
  /** PATCH /api/v1/supervisor/profile (SUPERVISOR only). */
  updateSupervisorProfile(request: UpdateProfileRequestDto): Promise<unknown>;
  /** POST /api/v1/auth/change-password (any signed-in role). */
  changePassword(request: ChangePasswordRequestDto): Promise<unknown>;
}

export const httpProfileApi: ProfileApi = {
  getEmployeeProfile: () => httpClient.get(endpoints.profile.employee),
  getSupervisorProfile: () => httpClient.get(endpoints.profile.supervisor),
  updateEmployeeProfile: (request) =>
    httpClient.patch(endpoints.profile.employee, request, {
      fieldErrorMap: updateProfileFieldErrorMap,
    }),
  updateSupervisorProfile: (request) =>
    httpClient.patch(endpoints.profile.supervisor, request, {
      fieldErrorMap: updateProfileFieldErrorMap,
    }),
  changePassword: (request) =>
    httpClient.post(endpoints.auth.changePassword, request, {
      fieldErrorMap: changePasswordFieldErrorMap,
      credentialErrorMap: changePasswordCredentialErrorMap,
    }),
};
