import { ApiError } from '@/shared/api/apiError';
import type { HttpAuthBridge } from '@/shared/api/httpClient';
import { configureHttpAuth } from '@/shared/api/httpClient';
import {
  deleteRefreshToken,
  readAccessToken,
  writeAccessToken,
  writeRefreshToken,
} from '@/shared/lib/secureStorage';
import { encodeBase64Url } from '@/shared/utils/base64';

import { authRepository } from '../../data/authRepository';
import { useSessionStore } from '../../store/sessionStore';
import {
  adoptSessionTokens,
  cancelPendingPasswordChange,
  completeFirstPassword,
  endSession,
  hasPendingPasswordChange,
  initializeSession,
  signIn,
} from '../session';

jest.mock('../../data/authRepository', () => ({
  authRepository: {
    login: jest.fn(),
    setFirstPassword: jest.fn(),
    refresh: jest.fn(),
    logout: jest.fn(() => Promise.resolve()),
  },
}));
jest.mock('@/shared/lib/secureStorage', () => ({
  readAccessToken: jest.fn(() => Promise.resolve(null)),
  writeAccessToken: jest.fn(() => Promise.resolve()),
  deleteAccessToken: jest.fn(() => Promise.resolve()),
  readRefreshToken: jest.fn(() => Promise.resolve(null)),
  writeRefreshToken: jest.fn(() => Promise.resolve()),
  deleteRefreshToken: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/shared/lib/queryClient', () => ({
  clearQueryCache: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/shared/lib/sentry', () => ({ setSentryUser: jest.fn() }));
jest.mock('@/shared/api/httpClient', () => ({ configureHttpAuth: jest.fn() }));
jest.mock('@/shared/lib/logger', () => ({
  logger: { breadcrumb: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

const login = jest.mocked(authRepository.login);
const setFirstPassword = jest.mocked(authRepository.setFirstPassword);
const refresh = jest.mocked(authRepository.refresh);
const logout = jest.mocked(authRepository.logout);

let tokenCounter = 0;

/** A readable token for `sub`; each call returns a different one, like the backend's. */
function makeToken(sub = 'user-uuid'): string {
  tokenCounter += 1;
  const header = encodeBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role: 'EMPLOYEE',
      userId: 'user00007',
      phone: '0712345674',
      iat: tokenCounter,
    }),
  );
  return `${header}.${payload}.signature`;
}

function loginResult(mustChangePassword: boolean, refreshToken: string | null = 'refresh-1') {
  return { accessToken: makeToken(), refreshToken, mustChangePassword };
}

const CREDENTIALS = { phone: '71 234 5674', password: 'temp123' };

describe('signing in with a temporary password', () => {
  afterEach(() => {
    jest.clearAllMocks();
    cancelPendingPasswordChange();
    useSessionStore.setState({ user: null, status: 'signedOut' });
  });

  it('does not start a session: the user must set a password first', async () => {
    login.mockResolvedValue(loginResult(true, null));

    await expect(signIn(CREDENTIALS)).resolves.toEqual({ status: 'mustChangePassword' });

    expect(hasPendingPasswordChange()).toBe(true);
    expect(writeAccessToken).not.toHaveBeenCalled();
    expect(useSessionStore.getState().status).not.toBe('signedIn');
  });

  it('starts the session with the token the new password brings', async () => {
    login.mockResolvedValue(loginResult(true, null));
    setFirstPassword.mockResolvedValue({ accessToken: makeToken(), refreshToken: 'refresh-new' });
    await signIn(CREDENTIALS);

    const user = await completeFirstPassword('Ruwan@2026');

    expect(setFirstPassword).toHaveBeenCalledWith(CREDENTIALS, 'Ruwan@2026');
    expect(user).toMatchObject({ id: 'user-uuid', employeeId: 'user00007' });
    expect(writeAccessToken).toHaveBeenCalled();
    expect(writeRefreshToken).toHaveBeenCalledWith('refresh-new');
    expect(useSessionStore.getState().status).toBe('signedIn');
    expect(hasPendingPasswordChange()).toBe(false);
  });

  it('keeps the waiting sign-in after a failed attempt, so the user can try again', async () => {
    login.mockResolvedValue(loginResult(true, null));
    setFirstPassword.mockRejectedValue(new Error('offline'));
    await signIn(CREDENTIALS);

    await expect(completeFirstPassword('Ruwan@2026')).rejects.toThrow('offline');
    expect(hasPendingPasswordChange()).toBe(true);
  });

  it('asks to sign in again when nothing is waiting (e.g. after a restart)', async () => {
    await expect(completeFirstPassword('Ruwan@2026')).rejects.toMatchObject({
      type: 'unauthorized',
      message: 'Sign in again to set your password.',
    });
    expect(setFirstPassword).not.toHaveBeenCalled();
  });

  it('signs in at once when no new password is needed', async () => {
    login.mockResolvedValue(loginResult(false));

    await expect(signIn({ phone: '771234567', password: 'secret1' })).resolves.toMatchObject({
      status: 'signedIn',
    });
    expect(hasPendingPasswordChange()).toBe(false);
  });
});

describe('adoptSessionTokens (the session change-password returns)', () => {
  afterEach(() => {
    jest.clearAllMocks();
    useSessionStore.setState({ user: null, status: 'signedOut' });
  });

  it('takes a fresh token for the signed-in user', async () => {
    login.mockResolvedValue(loginResult(false));
    await signIn({ phone: '771234567', password: 'secret1' });
    jest.mocked(writeAccessToken).mockClear();

    await expect(
      adoptSessionTokens({ accessToken: makeToken(), refreshToken: 'refresh-2' }),
    ).resolves.toBe(true);
    expect(writeAccessToken).toHaveBeenCalledTimes(1);
    expect(writeRefreshToken).toHaveBeenLastCalledWith('refresh-2');
  });

  it('ignores a token for someone else, or when nobody is signed in', async () => {
    await expect(
      adoptSessionTokens({ accessToken: makeToken(), refreshToken: null }),
    ).resolves.toBe(false);

    login.mockResolvedValue(loginResult(false));
    await signIn({ phone: '771234567', password: 'secret1' });
    jest.mocked(writeAccessToken).mockClear();
    await expect(
      adoptSessionTokens({ accessToken: makeToken('someone-else'), refreshToken: 'x' }),
    ).resolves.toBe(false);
    expect(writeAccessToken).not.toHaveBeenCalled();
  });
});

describe('renewing the session after a 401 (backend dev: 15-minute access tokens)', () => {
  let bridge: HttpAuthBridge;

  beforeAll(async () => {
    jest.mocked(readAccessToken).mockResolvedValue(null);
    await initializeSession();
    const configured = jest.mocked(configureHttpAuth).mock.calls[0]?.[0];
    if (!configured) throw new Error('initializeSession did not connect the HTTP client');
    bridge = configured;
  });

  afterEach(async () => {
    await endSession('expired');
    jest.clearAllMocks();
    useSessionStore.setState({ user: null, status: 'signedOut' });
  });

  async function signedIn(refreshToken: string | null = 'refresh-1'): Promise<string> {
    const result = loginResult(false, refreshToken);
    login.mockResolvedValue(result);
    await signIn({ phone: '771234567', password: 'secret1' });
    jest.mocked(writeAccessToken).mockClear();
    jest.mocked(writeRefreshToken).mockClear();
    return result.accessToken;
  }

  it('swaps the refresh token for a new pair and keeps both', async () => {
    const first = await signedIn();
    const renewed = makeToken();
    refresh.mockResolvedValue({ accessToken: renewed, refreshToken: 'refresh-2' });

    await expect(bridge.refreshAccessToken()).resolves.toBe(renewed);

    expect(refresh).toHaveBeenCalledWith('refresh-1');
    expect(bridge.getAccessToken()).toBe(renewed);
    expect(bridge.getAccessToken()).not.toBe(first);
    expect(writeRefreshToken).toHaveBeenCalledWith('refresh-2');
    expect(writeAccessToken).toHaveBeenCalledWith(renewed);
  });

  it('never sends a spent refresh token twice', async () => {
    await signedIn();
    refresh.mockResolvedValueOnce({ accessToken: makeToken(), refreshToken: 'refresh-2' });
    await bridge.refreshAccessToken();
    refresh.mockResolvedValueOnce({ accessToken: makeToken(), refreshToken: 'refresh-3' });
    await bridge.refreshAccessToken();

    expect(refresh.mock.calls.map(([token]) => token)).toEqual(['refresh-1', 'refresh-2']);
  });

  it('resolves to null (the session ends) when the server refuses the refresh token', async () => {
    await signedIn();
    refresh.mockRejectedValue(
      new ApiError({
        type: 'unauthorized',
        message: 'Refresh token has been revoked',
        status: 401,
      }),
    );

    await expect(bridge.refreshAccessToken()).resolves.toBeNull();
  });

  it('keeps the session and rejects when the renewal could not be tried (offline)', async () => {
    const first = await signedIn();
    const offline = new ApiError({ type: 'network', message: 'offline' });
    refresh.mockRejectedValue(offline);

    await expect(bridge.refreshAccessToken()).rejects.toBe(offline);
    expect(bridge.getAccessToken()).toBe(first);
  });

  it('resolves to null without asking the server when there is no refresh token', async () => {
    await signedIn(null);

    await expect(bridge.refreshAccessToken()).resolves.toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('refuses a renewed token for another user', async () => {
    await signedIn();
    refresh.mockResolvedValue({ accessToken: makeToken('someone-else'), refreshToken: 'r' });

    await expect(bridge.refreshAccessToken()).resolves.toBeNull();
  });

  it('revokes the refresh session on the server when the user signs out', async () => {
    const access = await signedIn();

    await endSession('signedOut');

    expect(logout).toHaveBeenCalledWith('refresh-1', access);
    expect(deleteRefreshToken).toHaveBeenCalled();
  });

  it('does not call logout when the session merely expired', async () => {
    await signedIn();

    await endSession('expired');

    expect(logout).not.toHaveBeenCalled();
  });
});
