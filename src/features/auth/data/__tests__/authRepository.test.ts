import { authApi } from '../../api';
import { authRepository } from '../authRepository';

jest.mock('../../api', () => ({
  authApi: { login: jest.fn(), setFirstPassword: jest.fn(), refresh: jest.fn(), logout: jest.fn() },
}));
jest.mock('@/shared/lib/logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    breadcrumb: jest.fn(),
  },
}));

const login = jest.mocked(authApi.login);
const setFirstPassword = jest.mocked(authApi.setFirstPassword);
const refresh = jest.mocked(authApi.refresh);
const logout = jest.mocked(authApi.logout);

describe('authRepository.login', () => {
  afterEach(() => {
    login.mockReset();
  });

  it('sends the normalised identifier and returns the session tokens', async () => {
    login.mockResolvedValue({
      accessToken: 'header.payload.signature',
      refreshToken: 'refresh-token',
      tokenType: 'Bearer',
      expiresIn: '15m',
      mustChangePassword: false,
      user: { id: 'user-uuid', role: 'EMPLOYEE', userType: 'STAFF', mustChangePassword: false },
    });

    await expect(
      authRepository.login({ phone: '077 123 4567', password: 'secret1' }),
    ).resolves.toEqual({
      accessToken: 'header.payload.signature',
      refreshToken: 'refresh-token',
      mustChangePassword: false,
    });
    expect(login).toHaveBeenCalledWith({ phone: '+94771234567', password: 'secret1' });
  });

  it('reports an account still on its temporary password', async () => {
    login.mockResolvedValue({
      accessToken: 'header.payload.signature',
      mustChangePassword: true,
      user: { id: 'user-uuid', role: 'EMPLOYEE', mustChangePassword: true },
    });

    await expect(
      authRepository.login({ phone: '771234567', password: 'temp123' }),
    ).resolves.toMatchObject({ mustChangePassword: true });
  });

  it('treats a login response without the flag (an older backend) as a normal sign-in', async () => {
    login.mockResolvedValue({ accessToken: 'a.b.c', user: { id: 'user-uuid', role: 'EMPLOYEE' } });

    await expect(
      authRepository.login({ phone: '771234567', password: 'secret1' }),
    ).resolves.toEqual({ accessToken: 'a.b.c', refreshToken: null, mustChangePassword: false });
  });

  it.each(['SUPERVISOR', 'ADMIN', 'SUPERADMIN'])(
    'refuses a %s account before a session starts: the app is for employees',
    async (role) => {
      login.mockResolvedValue({
        accessToken: 'header.payload.signature',
        user: { id: 'user-uuid', role },
      });

      await expect(
        authRepository.login({ phone: '+9876543210', password: 'secret1' }),
      ).rejects.toMatchObject({
        type: 'forbidden',
        isRetryable: false,
        hasFieldErrors: false,
        message: 'This app is for employees. Supervisors and admins use the web dashboard.',
      });
    },
  );

  it('rejects a payload that breaks the contract', async () => {
    login.mockResolvedValue({ token: 'not-the-expected-shape' });

    await expect(
      authRepository.login({ phone: '771234567', password: 'secret1' }),
    ).rejects.toMatchObject({ type: 'server', isRetryable: false });
  });
});

describe('authRepository.setFirstPassword', () => {
  afterEach(() => {
    setFirstPassword.mockReset();
  });

  it('sends the sign-in identifier, the temporary password and the new one, and returns the tokens', async () => {
    setFirstPassword.mockResolvedValue({
      accessToken: 'new.token.value',
      refreshToken: 'new-refresh',
      mustChangePassword: false,
      user: { id: 'user-uuid', role: 'EMPLOYEE', mustChangePassword: false },
    });

    await expect(
      authRepository.setFirstPassword({ phone: '71 234 5674', password: 'temp123' }, 'Ruwan@2026'),
    ).resolves.toEqual({ accessToken: 'new.token.value', refreshToken: 'new-refresh' });
    expect(setFirstPassword).toHaveBeenCalledWith({
      phoneOrUserId: '+94712345674',
      temporaryPassword: 'temp123',
      newPassword: 'Ruwan@2026',
    });
  });

  it('refuses a non-employee account here too', async () => {
    setFirstPassword.mockResolvedValue({
      accessToken: 'new.token.value',
      user: { id: 'user-uuid', role: 'SUPERVISOR' },
    });

    await expect(
      authRepository.setFirstPassword({ phone: 'user00001', password: 'temp123' }, 'Jane@2026'),
    ).rejects.toMatchObject({ type: 'forbidden' });
  });
});

describe('authRepository.refresh and logout', () => {
  afterEach(() => {
    refresh.mockReset();
    logout.mockReset();
  });

  it('swaps the refresh token for the new pair', async () => {
    refresh.mockResolvedValue({
      accessToken: 'next.access.token',
      refreshToken: 'next-refresh',
      tokenType: 'Bearer',
      expiresIn: '15m',
      user: { id: 'user-uuid' },
    });

    await expect(authRepository.refresh('spent-refresh')).resolves.toEqual({
      accessToken: 'next.access.token',
      refreshToken: 'next-refresh',
    });
    expect(refresh).toHaveBeenCalledWith({ refreshToken: 'spent-refresh' });
  });

  it('rejects a refresh answer without a new refresh token (contract drift)', async () => {
    refresh.mockResolvedValue({ accessToken: 'next.access.token' });

    await expect(authRepository.refresh('spent-refresh')).rejects.toMatchObject({
      type: 'server',
    });
  });

  it('sends the refresh token with the ended session token to logout', async () => {
    logout.mockResolvedValue(null);

    await authRepository.logout('refresh-1', 'access.token');

    expect(logout).toHaveBeenCalledWith({ refreshToken: 'refresh-1' }, 'access.token');
  });
});
