import { makeProfile } from '../../__fixtures__/profileFixtures';
import {
  accountNumberLast4,
  bankSummary,
  genderLabel,
  hasCompleteBankDetails,
  roleLabel,
  signOutWarning,
  teamSummary,
  toGender,
} from '../profileRules';

describe('roleLabel', () => {
  it('names each role for people', () => {
    expect(roleLabel('EMPLOYEE')).toBe('Employee');
    expect(roleLabel('SUPERVISOR')).toBe('Supervisor');
    expect(roleLabel('SUPERADMIN')).toBe('Super admin');
  });
});

describe('signOutWarning', () => {
  it('has nothing to say when nothing would be lost', () => {
    expect(signOutWarning({ submissions: 0, accepts: 0 })).toBeNull();
  });

  it('warns about one submission', () => {
    expect(signOutWarning({ submissions: 1, accepts: 0 })).toBe(
      "1 submission hasn't reached the server yet. Signing out now deletes it from this phone.",
    );
  });

  it('warns about submissions and offline accepts together', () => {
    expect(signOutWarning({ submissions: 2, accepts: 1 })).toBe(
      "2 submissions and 1 task acceptance haven't reached the server yet. Signing out now deletes them from this phone.",
    );
  });

  it('warns about accepts alone', () => {
    expect(signOutWarning({ submissions: 0, accepts: 2 })).toBe(
      "2 task acceptances haven't reached the server yet. Signing out now deletes them from this phone.",
    );
  });
});

describe('hasCompleteBankDetails', () => {
  it('returns true when bank, branch, holder and account number are all on file', () => {
    expect(hasCompleteBankDetails(makeProfile())).toBe(true);
  });

  it('returns false when profile is null or any bank field is missing', () => {
    expect(hasCompleteBankDetails(null)).toBe(false);
    expect(hasCompleteBankDetails(makeProfile({ bank: null }))).toBe(false);
    expect(hasCompleteBankDetails(makeProfile({ branch: null }))).toBe(false);
    expect(hasCompleteBankDetails(makeProfile({ accHolder: null }))).toBe(false);
    expect(hasCompleteBankDetails(makeProfile({ accountNumberLast4: null }))).toBe(false);
  });
});

describe('bank account display', () => {
  it('keeps only the last 4 digits of an account number', () => {
    expect(accountNumberLast4('800-123 4567')).toBe('4567');
    expect(accountNumberLast4('  ')).toBeNull();
    expect(accountNumberLast4(null)).toBeNull();
  });

  it('summarises complete bank details with the number masked', () => {
    expect(bankSummary(makeProfile())).toBe('Commercial Bank •••• 4567');
    expect(bankSummary(makeProfile({ bank: null }))).toBeNull();
  });
});

describe('gender', () => {
  it('reads what an admin typed as one of the backend values', () => {
    expect(toGender('Male')).toBe('MALE');
    expect(toGender('f')).toBe('FEMALE');
    expect(toGender('OTHER')).toBe('OTHER');
    expect(toGender('Prefer not to say')).toBeNull();
    expect(genderLabel('MALE')).toBe('Male');
    expect(genderLabel('Prefer not to say')).toBe('Prefer not to say');
  });
});

describe('teamSummary', () => {
  it('joins team names and their distinct supervisors', () => {
    expect(
      teamSummary([
        { id: '1', name: 'Team A', supervisorName: 'Jane Smith' },
        { id: '2', name: 'Team B', supervisorName: 'Jane Smith' },
      ]),
    ).toEqual({ team: 'Team A, Team B', supervisor: 'Jane Smith' });
    expect(teamSummary([])).toEqual({ team: null, supervisor: null });
  });
});
