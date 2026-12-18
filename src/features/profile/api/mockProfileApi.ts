/** Mock profile api for EXPO_PUBLIC_USE_MOCK_API=true: the signed-in mock account as a profile DTO. */
import {
  createMockSessionTokens,
  getMockAccount,
  mockNewPasswordErrors,
  getSessionUser,
  type UserRole,
} from '@/features/auth';
import { endpoints } from '@/shared/api/endpoints';
import { mockApiError, mockDelay } from '@/shared/api/mock';

import { changePasswordCredentialErrorMap, changePasswordFieldErrorMap } from '../data/dto';

import type { ProfileApi } from './profileApi';

const CHANGE_PASSWORD_ERRORS = {
  fieldErrorMap: changePasswordFieldErrorMap,
  credentialErrorMap: changePasswordCredentialErrorMap,
};
/** Mock sign-in takes any 6+ character password, so only a shorter "current" one is wrong here. */
const MOCK_MIN_CURRENT_LENGTH = 6;

const MOCK_CREATED_AT = '2026-10-05T11:00:00.000Z';

function mockProfile(role: UserRole, url: string): unknown {
  const user = getSessionUser();
  const account = user?.employeeId ? getMockAccount(user.employeeId) : undefined;
  if (!account) throw mockApiError(404, 'Employee not found', { method: 'GET', url });
  if (account.role !== role) throw mockApiError(403, 'Forbidden resource', { method: 'GET', url });
  // The backend's shape (API_CONTRACT §4), including fields the app ignores.
  return {
    id: account.id,
    userId: account.userId,
    name: account.name,
    phone: account.phone,
    role: account.role,
    imageUrl: null,
    age: account.userId === 'user00006' ? 28 : null,
    nic: null,
    gender: account.userId === 'user00006' ? 'Male' : null,
    email: null,
    isActive: account.isActive,
    createdAt: MOCK_CREATED_AT,
    createdBy: null,
  };
}

export const mockProfileApi: ProfileApi = {
  async getEmployeeProfile() {
    await mockDelay();
    return mockProfile('EMPLOYEE', endpoints.profile.employee);
  },
  async getSupervisorProfile() {
    await mockDelay();
    return mockProfile('SUPERVISOR', endpoints.profile.supervisor);
  },
  async changePassword(request) {
    await mockDelay();
    const http = { method: 'POST', url: endpoints.auth.changePassword };
    const passwordErrors = mockNewPasswordErrors(request.newPassword);
    if (passwordErrors.length > 0) {
      throw mockApiError(400, passwordErrors, http, CHANGE_PASSWORD_ERRORS);
    }
    if (request.currentPassword.length < MOCK_MIN_CURRENT_LENGTH) {
      throw mockApiError(401, 'Current password does not match.', http, CHANGE_PASSWORD_ERRORS);
    }
    if (request.newPassword === request.currentPassword) {
      throw mockApiError(
        403,
        'New password must be different from current password.',
        http,
        CHANGE_PASSWORD_ERRORS,
      );
    }
    // Backend dev answers with a new session (every other one is revoked); the interceptor lifts
    // the message out.
    const user = getSessionUser();
    const account = user?.employeeId ? getMockAccount(user.employeeId) : undefined;
    if (!account) return null;
    return {
      ...createMockSessionTokens(account),
      tokenType: 'Bearer',
      expiresIn: '15m',
      mustChangePassword: false,
    };
  },
};
