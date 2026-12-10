import { writeAccessToken } from '@/shared/lib/secureStorage';
import { encodeBase64Url } from '@/shared/utils/base64';

import { authRepository } from '../../data/authRepository';
import { useSessionStore } from '../../store/sessionStore';
import {
  adoptAccessToken,
  cancelPendingPasswordChange,
  completeFirstPassword,
  hasPendingPasswordChange,
  signIn,
} from '../session';

jest.mock('../../data/authRepository', () => ({
  authRepository: { login: jest.fn(), setFirstPassword: jest.fn() },
}));
jest.mock('@/shared/lib/secureStorage', () => ({
  readAccessToken: jest.fn(),
  writeAccessToken: jest.fn(() => Promise.resolve()),
  deleteAccessToken: jest.fn(() => Promise.resolve()),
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

function makeToken(sub = 'user-uuid'): string {
  const header = encodeBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role: 'EMPLOYEE',
      userId: 'user00007',
      phone: '0712345674',
    }),
  );
  return `${header}.${payload}.signature`;
}

const CREDENTIALS = { phone: '71 234 5674', password: 'temp123' };

describe('signing in with a temporary password', () => {
  afterEach(() => {
    jest.clearAllMocks();
    cancelPendingPasswordChange();
    useSessionStore.setState({ user: null, status: 'signedOut' });
  });

  it('does not start a session: the user must set a password first', async () => {
    login.mockResolvedValue({ accessToken: makeToken(), mustChangePassword: true });

    await expect(signIn(CREDENTIALS)).resolves.toEqual({ status: 'mustChangePassword' });

    expect(hasPendingPasswordChange()).toBe(true);
    expect(writeAccessToken).not.toHaveBeenCalled();
    expect(useSessionStore.getState().status).not.toBe('signedIn');
  });

  it('starts the session with the token the new password brings', async () => {
    login.mockResolvedValue({ accessToken: makeToken(), mustChangePassword: true });
    setFirstPassword.mockResolvedValue(makeToken());
    await signIn(CREDENTIALS);

    const user = await completeFirstPassword('Ruwan@2026');

    expect(setFirstPassword).toHaveBeenCalledWith(CREDENTIALS, 'Ruwan@2026');
    expect(user).toMatchObject({ id: 'user-uuid', employeeId: 'user00007' });
    expect(writeAccessToken).toHaveBeenCalled();
    expect(useSessionStore.getState().status).toBe('signedIn');
    expect(hasPendingPasswordChange()).toBe(false);
  });

  it('keeps the waiting sign-in after a failed attempt, so the user can try again', async () => {
    login.mockResolvedValue({ accessToken: makeToken(), mustChangePassword: true });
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
    login.mockResolvedValue({ accessToken: makeToken(), mustChangePassword: false });

    await expect(signIn({ phone: '771234567', password: 'secret1' })).resolves.toMatchObject({
      status: 'signedIn',
    });
    expect(hasPendingPasswordChange()).toBe(false);
  });
});

describe('adoptAccessToken (the token change-password returns)', () => {
  afterEach(() => {
    jest.clearAllMocks();
    useSessionStore.setState({ user: null, status: 'signedOut' });
  });

  it('takes a fresh token for the signed-in user', async () => {
    login.mockResolvedValue({ accessToken: makeToken(), mustChangePassword: false });
    await signIn({ phone: '771234567', password: 'secret1' });
    jest.mocked(writeAccessToken).mockClear();

    await expect(adoptAccessToken(makeToken())).resolves.toBe(true);
    expect(writeAccessToken).toHaveBeenCalledTimes(1);
  });

  it('ignores a token for someone else, or when nobody is signed in', async () => {
    await expect(adoptAccessToken(makeToken())).resolves.toBe(false);

    login.mockResolvedValue({ accessToken: makeToken(), mustChangePassword: false });
    await signIn({ phone: '771234567', password: 'secret1' });
    jest.mocked(writeAccessToken).mockClear();
    await expect(adoptAccessToken(makeToken('someone-else'))).resolves.toBe(false);
    expect(writeAccessToken).not.toHaveBeenCalled();
  });
});
