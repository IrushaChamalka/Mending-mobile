import { fireEvent, render, screen } from '@testing-library/react-native';

import type { ProfileViewModel } from '../../hooks/useProfileViewModel';
import ProfileScreen from '../ProfileScreen';

jest.mock('../../hooks/useProfileViewModel', () => ({ useProfileViewModel: jest.fn() }));

const { useProfileViewModel } = jest.requireMock<{ useProfileViewModel: jest.Mock }>(
  '../../hooks/useProfileViewModel',
);

function makeViewModel(overrides: Partial<ProfileViewModel> = {}): ProfileViewModel {
  return {
    name: 'Kasun Fernando',
    roleLabel: 'Employee',
    imageUrl: null,
    employeeId: 'user00006',
    phone: '+94 77 123 4567',
    age: '28',
    gender: 'Male',
    email: 'kasun@example.com',
    nic: '981234567V',
    team: 'Mending Team A',
    supervisor: 'Jane Smith',
    bankSummary: 'Commercial Bank •••• 4567',
    hasBankDetails: true,
    appVersion: 'StitchFlow 1.0.0',
    syncPill: { status: 'synced', pendingCount: 0, failedCount: 0 },
    isConfirmingSignOut: false,
    signOutMessage: '',
    isSigningOut: false,
    openSyncCenter: jest.fn(),
    openEditProfile: jest.fn(),
    openBankDetails: jest.fn(),
    openPhotoCapture: jest.fn(),
    openChangePassword: jest.fn(),
    signOut: jest.fn(),
    confirmSignOut: jest.fn(),
    cancelSignOut: jest.fn(),
    ...overrides,
  };
}

describe('ProfileScreen', () => {
  it('shows the details and the account rows (E 6.1)', async () => {
    const viewModel = makeViewModel();
    useProfileViewModel.mockReturnValue(viewModel);
    await render(<ProfileScreen />);

    expect(screen.getByText('Kasun Fernando')).toBeTruthy();
    expect(screen.getByText('Employee')).toBeTruthy();
    expect(screen.getByText('28')).toBeTruthy();
    expect(screen.getByText('Mending Team A')).toBeTruthy();
    expect(screen.getByText('Jane Smith')).toBeTruthy();
    expect(screen.getByText('Commercial Bank •••• 4567')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('profile-edit'));
    expect(viewModel.openEditProfile).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('profile-bank-details'));
    expect(viewModel.openBankDetails).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('profile-change-password'));
    expect(viewModel.openChangePassword).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('profile-change-photo'));
    expect(viewModel.openPhotoCapture).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('profile-sign-out'));
    expect(viewModel.signOut).toHaveBeenCalled();
  });

  it('leaves out the photo link while the profile photo upload is off', async () => {
    useProfileViewModel.mockReturnValue(makeViewModel({ openPhotoCapture: null }));
    await render(<ProfileScreen />);

    expect(screen.queryByTestId('profile-change-photo')).toBeNull();
  });

  it('leaves out the team rows when the employee has no team', async () => {
    useProfileViewModel.mockReturnValue(makeViewModel({ team: null, supervisor: null }));
    await render(<ProfileScreen />);
    expect(screen.queryByText('Team')).toBeNull();
    expect(screen.queryByText('Supervisor')).toBeNull();
  });

  it('asks for bank details when none are on file', async () => {
    useProfileViewModel.mockReturnValue(
      makeViewModel({ hasBankDetails: false, bankSummary: 'Not added' }),
    );
    await render(<ProfileScreen />);
    expect(screen.getByText('Add bank details')).toBeTruthy();
  });
});
