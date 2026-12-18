import { endpoints } from '@/shared/api/endpoints';
import { httpClient } from '@/shared/api/httpClient';

import {
  firstTimePasswordCredentialErrorMap,
  firstTimePasswordFieldErrorMap,
  loginFieldErrorMap,
  type FirstTimePasswordRequestDto,
  type MobileLoginRequestDto,
  type RefreshTokenRequestDto,
} from '../data/dto';

/** Raw auth calls. Each resolves to the response's `data` payload, which the data layer validates. */
export interface AuthApi {
  /** POST /api/v1/auth/mobile/login */
  login(request: MobileLoginRequestDto): Promise<unknown>;
  /** POST /api/v1/auth/first-time-password: swaps the admin's temporary password for the user's own. */
  setFirstPassword(request: FirstTimePasswordRequestDto): Promise<unknown>;
  /** POST /api/v1/auth/refresh: a new access token and a new (rotated) refresh token. */
  refresh(request: RefreshTokenRequestDto): Promise<unknown>;
  /**
   * POST /api/v1/auth/logout with the token of the session being ended (it is already cleared
   * from the client by then), so the backend revokes this device's refresh session.
   */
  logout(request: RefreshTokenRequestDto, accessToken: string): Promise<unknown>;
}

export const httpAuthApi: AuthApi = {
  login: (request) =>
    httpClient.post(endpoints.auth.mobileLogin, request, {
      skipAuth: true,
      // The backend's 401 messages are the design's alert copy (M 1.2, M 1.3).
      useServerMessage: true,
      fieldErrorMap: loginFieldErrorMap,
    }),
  setFirstPassword: (request) =>
    httpClient.post(endpoints.auth.firstTimePassword, request, {
      skipAuth: true,
      // "Temporary password does not match.", "Password has already been initialized…"
      useServerMessage: true,
      fieldErrorMap: firstTimePasswordFieldErrorMap,
      credentialErrorMap: firstTimePasswordCredentialErrorMap,
    }),
  // Sent without the access token: the refresh token is the credential, and its 401 must not
  // start another renewal.
  refresh: (request) => httpClient.post(endpoints.auth.refresh, request, { skipAuth: true }),
  logout: (request, accessToken) =>
    httpClient.post(endpoints.auth.logout, request, { authToken: accessToken }),
};
