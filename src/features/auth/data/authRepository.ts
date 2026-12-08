import { ApiError } from '@/shared/api/apiError';
import { endpoints } from '@/shared/api/endpoints';
import { parseResponse } from '@/shared/api/parseResponse';

import { authApi } from '../api';
import { canUseEmployeeApp, EMPLOYEES_ONLY_MESSAGE } from '../domain/employeeAccess';
import { toLoginIdentifier } from '../domain/loginIdentifier';
import type { LoginCredentials } from '../types';

import {
  mobileLoginResponseSchema,
  type FirstTimePasswordRequestDto,
  type MobileLoginRequestDto,
  type MobileLoginResponseDto,
} from './dto';

/** What a successful login returns. */
export interface LoginResult {
  accessToken: string;
  /** The account still has its admin-issued temporary password. */
  mustChangePassword: boolean;
}

/**
 * Refuses supervisor and admin accounts with a `forbidden` ApiError: the app is for employees only,
 * and refusing before the token is used means it is never stored.
 */
function assertEmployee(response: MobileLoginResponseDto, endpoint: string): void {
  if (canUseEmployeeApp(response.user.role)) return;
  throw new ApiError({
    type: 'forbidden',
    message: EMPLOYEES_ONLY_MESSAGE,
    endpoint,
    method: 'POST',
    retryable: false,
  });
}

export const authRepository = {
  /** Exchanges sign-in credentials for an access token. Rejects with ApiError. */
  async login(credentials: LoginCredentials): Promise<LoginResult> {
    const url = endpoints.auth.mobileLogin;
    const request: MobileLoginRequestDto = {
      phone: toLoginIdentifier(credentials.phone),
      password: credentials.password,
    };
    const response = parseResponse(mobileLoginResponseSchema, await authApi.login(request), url);
    assertEmployee(response, url);
    return {
      accessToken: response.accessToken,
      mustChangePassword: response.mustChangePassword ?? response.user.mustChangePassword ?? false,
    };
  },

  /**
   * Replaces the temporary password with the user's own and resolves to a fresh access token
   * (POST /auth/first-time-password). `credentials` are the ones that just signed in.
   */
  async setFirstPassword(credentials: LoginCredentials, newPassword: string): Promise<string> {
    const url = endpoints.auth.firstTimePassword;
    const request: FirstTimePasswordRequestDto = {
      phoneOrUserId: toLoginIdentifier(credentials.phone),
      temporaryPassword: credentials.password,
      newPassword,
    };
    const response = parseResponse(
      mobileLoginResponseSchema,
      await authApi.setFirstPassword(request),
      url,
    );
    assertEmployee(response, url);
    return response.accessToken;
  },
};
