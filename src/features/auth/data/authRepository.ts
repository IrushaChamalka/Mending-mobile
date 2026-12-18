import { ApiError } from '@/shared/api/apiError';
import { endpoints } from '@/shared/api/endpoints';
import { parseResponse } from '@/shared/api/parseResponse';

import { authApi } from '../api';
import { canUseEmployeeApp, EMPLOYEES_ONLY_MESSAGE } from '../domain/employeeAccess';
import { toLoginIdentifier } from '../domain/loginIdentifier';
import type { LoginCredentials } from '../types';

import {
  mobileLoginResponseSchema,
  refreshResponseSchema,
  type FirstTimePasswordRequestDto,
  type MobileLoginRequestDto,
  type MobileLoginResponseDto,
} from './dto';

/** The tokens of a session (backend dev: a 15-minute access token and a rotating refresh token). */
export interface SessionTokens {
  accessToken: string;
  /** Null when the server issued none (a temporary-password login, or a backend before dev). */
  refreshToken: string | null;
}

/** What a successful login returns. */
export interface LoginResult extends SessionTokens {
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
      refreshToken: response.refreshToken ?? null,
      mustChangePassword: response.mustChangePassword ?? response.user.mustChangePassword ?? false,
    };
  },

  /**
   * Replaces the temporary password with the user's own and resolves to the new session's tokens
   * (POST /auth/first-time-password). `credentials` are the ones that just signed in.
   */
  async setFirstPassword(
    credentials: LoginCredentials,
    newPassword: string,
  ): Promise<SessionTokens> {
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
    return { accessToken: response.accessToken, refreshToken: response.refreshToken ?? null };
  },

  /**
   * Swaps a refresh token for a new pair (POST /auth/refresh). The old refresh token is spent
   * either way: the backend revokes the whole session if it is ever sent again.
   */
  async refresh(refreshToken: string): Promise<SessionTokens> {
    const url = endpoints.auth.refresh;
    const response = parseResponse(
      refreshResponseSchema,
      await authApi.refresh({ refreshToken }),
      url,
    );
    return { accessToken: response.accessToken, refreshToken: response.refreshToken };
  },

  /** Revokes the session's refresh token on the server (POST /auth/logout). */
  async logout(refreshToken: string, accessToken: string): Promise<void> {
    await authApi.logout({ refreshToken }, accessToken);
  },
};
