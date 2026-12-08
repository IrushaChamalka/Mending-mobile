import { decodeAccessToken } from '../../data/accessToken';
import { mobileLoginResponseSchema } from '../../data/dto';
import { settleWithTimers as afterDelay } from '@/test-utils/timers';

import { findMockAccountByPhone, mockAuthApi } from '../mockAuthApi';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('mockAuthApi.login', () => {
  it('returns the backend DTO shape with a token the session can read', async () => {
    const payload = await afterDelay(
      mockAuthApi.login({ phone: '+94771234567', password: 'secret1' }),
    );
    const response = mobileLoginResponseSchema.parse(payload);
    expect(decodeAccessToken(response.accessToken)).toMatchObject({
      role: 'EMPLOYEE',
      userId: 'user00006',
      phone: '+94771234567',
    });
    expect(response.user).toMatchObject({ name: 'Kasun Fernando', userType: 'STAFF' });
  });

  it.each(['0771234567', '771234567', 'user00006'])(
    'matches %p like the backend does',
    async (phone) => {
      await expect(
        afterDelay(mockAuthApi.login({ phone, password: 'secret1' })),
      ).resolves.toBeTruthy();
    },
  );

  it('rejects unknown numbers with the design copy', async () => {
    await expect(
      afterDelay(mockAuthApi.login({ phone: '+94700000000', password: 'secret1' })),
    ).rejects.toMatchObject({
      type: 'unauthorized',
      message: 'Incorrect mobile number or password.',
    });
  });

  it('rejects the inactive account with the design copy', async () => {
    await expect(
      afterDelay(mockAuthApi.login({ phone: '+94712345673', password: 'secret1' })),
    ).rejects.toMatchObject({
      type: 'unauthorized',
      message: 'Your account is inactive. Please contact your supervisor.',
    });
  });

  it('fails short passwords like the backend validation pipe, mapped to the field', async () => {
    await expect(
      afterDelay(mockAuthApi.login({ phone: '+94771234567', password: '123' })),
    ).rejects.toMatchObject({
      type: 'validation',
      fieldErrors: { password: 'Password must be at least 6 characters' },
    });
  });
});

describe('mock accounts', () => {
  it('signs the seed supervisor in like the backend does (the app refuses the role)', async () => {
    const payload = await afterDelay(
      mockAuthApi.login({ phone: '+9876543210', password: 'secret1' }),
    );
    expect(mobileLoginResponseSchema.parse(payload).user).toMatchObject({ role: 'SUPERVISOR' });
  });

  it.each(['+94771234567', '0771234567', '771234567'])(
    'finds the account for %p by number only',
    (phone) => {
      expect(findMockAccountByPhone(phone)?.userId).toBe('user00006');
    },
  );

  it('does not treat an employee ID as a number', () => {
    expect(findMockAccountByPhone('user00006')).toBeUndefined();
  });
});

describe('mockAuthApi.setFirstPassword', () => {
  const temporary = { phone: '+94712345674', password: 'temp1234' };

  it('flags the account on its temporary password, then clears the flag once replaced', async () => {
    const first = mobileLoginResponseSchema.parse(await afterDelay(mockAuthApi.login(temporary)));
    expect(first.mustChangePassword).toBe(true);

    await expect(
      afterDelay(
        mockAuthApi.setFirstPassword({
          phoneOrUserId: temporary.phone,
          temporaryPassword: temporary.password,
          newPassword: temporary.password,
        }),
      ),
    ).rejects.toMatchObject({
      type: 'validation',
      status: 403,
      fieldErrors: { newPassword: 'New password cannot be identical to the temporary password.' },
    });

    const set = mobileLoginResponseSchema.parse(
      await afterDelay(
        mockAuthApi.setFirstPassword({
          phoneOrUserId: temporary.phone,
          temporaryPassword: temporary.password,
          newPassword: 'Ruwan@2026',
        }),
      ),
    );
    expect(set.mustChangePassword).toBe(false);

    const again = mobileLoginResponseSchema.parse(
      await afterDelay(mockAuthApi.login({ phone: temporary.phone, password: 'Ruwan@2026' })),
    );
    expect(again.mustChangePassword).toBe(false);
  });

  it('refuses an account whose password is already set', async () => {
    await expect(
      afterDelay(
        mockAuthApi.setFirstPassword({
          phoneOrUserId: '+94771234567',
          temporaryPassword: 'secret1',
          newPassword: 'Kasun@2026',
        }),
      ),
    ).rejects.toMatchObject({ type: 'forbidden', status: 403 });
  });

  it('mirrors the 8-character minimum on the new-password field', async () => {
    await expect(
      afterDelay(
        mockAuthApi.setFirstPassword({
          phoneOrUserId: '+94712345674',
          temporaryPassword: 'temp123',
          newPassword: 'short',
        }),
      ),
    ).rejects.toMatchObject({
      type: 'validation',
      fieldErrors: { newPassword: 'New password must be at least 8 characters long' },
    });
  });
});
