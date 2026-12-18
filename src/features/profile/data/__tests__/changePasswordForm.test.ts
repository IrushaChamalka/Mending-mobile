import { changePasswordFormSchema } from '../changePasswordForm';

function messagesFor(values: {
  currentPassword?: string;
  newPassword: string;
  confirmPassword: string;
}): string[][] {
  const result = changePasswordFormSchema.safeParse({ currentPassword: 'OldPass#1', ...values });
  return result.success
    ? []
    : result.error.issues.map((issue) => [issue.path.join('.'), issue.message]);
}

describe('changePasswordFormSchema', () => {
  it('requires every field', () => {
    expect(messagesFor({ currentPassword: '', newPassword: '', confirmPassword: '' })).toEqual(
      expect.arrayContaining([
        ['currentPassword', 'Enter your current password.'],
        ['newPassword', 'Enter a new password.'],
        ['confirmPassword', 'Confirm your new password.'],
      ]),
    );
  });

  it('mirrors ChangePasswordDto: at least 8 characters', () => {
    expect(messagesFor({ newPassword: '1234567', confirmPassword: '1234567' })).toEqual([
      ['newPassword', 'Password must be at least 8 characters.'],
    ]);
  });

  it('refuses the current password as the new one, as the backend does', () => {
    expect(messagesFor({ newPassword: 'OldPass#1', confirmPassword: 'OldPass#1' })).toEqual([
      ['newPassword', 'Choose a password different from your current one.'],
    ]);
  });

  it('needs the confirmation to match', () => {
    expect(messagesFor({ newPassword: 'Secret12', confirmPassword: 'Secret21' })).toEqual([
      ['confirmPassword', 'Passwords do not match.'],
    ]);
  });

  it('mirrors ChangePasswordDto on backend dev: an uppercase letter and a number', () => {
    expect(messagesFor({ newPassword: 'secret12', confirmPassword: 'secret12' })).toEqual([
      ['newPassword', 'Password must contain an uppercase letter.'],
    ]);
    expect(messagesFor({ newPassword: 'Secretpw', confirmPassword: 'Secretpw' })).toEqual([
      ['newPassword', 'Password must contain a number.'],
    ]);
  });

  it('accepts a matching password, spaces included', () => {
    expect(messagesFor({ newPassword: ' Secret 1 ', confirmPassword: ' Secret 1 ' })).toEqual([]);
  });
});
