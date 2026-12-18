/**
 * Mock profile api for EXPO_PUBLIC_USE_MOCK_API=true, in backend dev's shapes: the signed-in mock
 * account as a profile DTO (user00006 has bank details on file, the others do not, so the bank
 * reminder shows), its team, and in-memory edits and photo.
 */
import {
  createMockSessionTokens,
  getMockAccount,
  mockNewPasswordErrors,
  getSessionUser,
  type UserRole,
} from '@/features/auth';
import { endpoints } from '@/shared/api/endpoints';
import { mockApiError, mockDelay } from '@/shared/api/mock';

import {
  changePasswordCredentialErrorMap,
  changePasswordFieldErrorMap,
  type UpdateProfileRequestDto,
} from '../data/dto';

import type { ProfileApi } from './profileApi';

const CHANGE_PASSWORD_ERRORS = {
  fieldErrorMap: changePasswordFieldErrorMap,
  credentialErrorMap: changePasswordCredentialErrorMap,
};
/** Mock sign-in takes any 6+ character password, so only a shorter "current" one is wrong here. */
const MOCK_MIN_CURRENT_LENGTH = 6;

const MOCK_CREATED_AT = '2026-10-05T11:00:00.000Z';
const MOCK_PHOTO_URL = 'https://mock.stitchflow.invalid/users/profile-photo.jpg';

/** user00006's bank details, matching the account the mock withdrawals list (BOC ···· 4421). */
const KASUN_BANK = {
  bank: 'Bank of Ceylon',
  branch: 'Biyagama',
  accHolder: 'K. Fernando',
  accNumber: '0074214421',
};

/** In-memory edits made during a mock session, keyed by user id. */
const mockOverrides = new Map<string, Partial<UpdateProfileRequestDto>>();

function mockProfile(role: UserRole, url: string): Record<string, unknown> {
  const user = getSessionUser();
  const account = user?.employeeId ? getMockAccount(user.employeeId) : undefined;
  if (!account) throw mockApiError(404, 'Employee not found', { method: 'GET', url });
  if (account.role !== role) throw mockApiError(403, 'Forbidden resource', { method: 'GET', url });
  const isKasun = account.userId === 'user00006';
  const overrides = { ...(isKasun ? KASUN_BANK : {}), ...mockOverrides.get(account.id) };
  // The backend's shape (API_CONTRACT §4), bank fields included (unmasked, as the backend sends them).
  return {
    id: account.id,
    userId: account.userId,
    name: overrides.name ?? account.name,
    phone: account.phone,
    role: account.role,
    imageUrl: overrides.imageUrl ?? null,
    age: overrides.age === undefined ? (isKasun ? 28 : null) : overrides.age,
    nic: overrides.nic ?? null,
    gender: overrides.gender ?? (isKasun ? 'Male' : null),
    email: overrides.email ?? null,
    bank: overrides.bank ?? null,
    branch: overrides.branch ?? null,
    accHolder: overrides.accHolder ?? null,
    accNumber: overrides.accNumber ?? null,
    isActive: account.isActive,
    createdAt: MOCK_CREATED_AT,
    createdBy: null,
  };
}

function updateMockProfile(
  role: UserRole,
  url: string,
  request: UpdateProfileRequestDto,
): Record<string, unknown> {
  const current = mockProfile(role, url);
  const id = String(current.id);
  const previous = mockOverrides.get(id) ?? {};
  mockOverrides.set(id, { ...previous, ...request });
  return { user: mockProfile(role, url) };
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
  async updateEmployeeProfile(request) {
    await mockDelay();
    return updateMockProfile('EMPLOYEE', endpoints.profile.employee, request);
  },
  async getEmployeeGroups() {
    await mockDelay();
    const url = endpoints.profile.groups;
    mockProfile('EMPLOYEE', url);
    return {
      count: 1,
      groups: [
        {
          id: '0c0c0c0c-1111-4111-8111-000000000001',
          name: 'Mending Team A',
          isActive: true,
          supervisor: {
            id: '5f1a8b0c-2d3e-4f4a-9b5c-6d7e8f9a0b11',
            userId: 'user00001',
            name: 'Jane Smith',
          },
          tasks: [],
        },
      ],
    };
  },
  async uploadProfilePicture() {
    await mockDelay();
    const url = endpoints.profile.picture;
    const current = mockProfile('EMPLOYEE', url);
    const id = String(current.id);
    mockOverrides.set(id, { ...mockOverrides.get(id), imageUrl: MOCK_PHOTO_URL });
    // The upload result, unwrapped by the backend's interceptor.
    return { url: MOCK_PHOTO_URL, key: 'users/profile.jpg', size: 0, mimeType: 'image/jpeg' };
  },
  async changePassword(request) {
    await mockDelay();
    const http = { method: 'POST', url: endpoints.auth.changePassword };
    const passwordErrors = mockNewPasswordErrors(request.newPassword);
    if (passwordErrors.length > 0) {
      throw mockApiError(400, passwordErrors, http, CHANGE_PASSWORD_ERRORS);
    }
    if (request.currentPassword.length < MOCK_MIN_CURRENT_LENGTH) {
      throw mockApiError(400, 'Current password does not match.', http, CHANGE_PASSWORD_ERRORS);
    }
    if (request.newPassword === request.currentPassword) {
      throw mockApiError(
        400,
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
