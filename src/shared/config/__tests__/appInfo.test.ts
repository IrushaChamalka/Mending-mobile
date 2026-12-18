import { appVersionLabel } from '../appInfo';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: null } }));

describe('appVersionLabel', () => {
  it('adds the build number the build scripts set', () => {
    expect(appVersionLabel({ name: 'StitchFlow', version: '1.0.0', buildNumber: 504832 })).toBe(
      'StitchFlow 1.0.0 (504832)',
    );
  });

  it('leaves it out when the build has none (development and EAS builds)', () => {
    expect(appVersionLabel({ name: 'StitchFlow', version: '1.0.0', buildNumber: null })).toBe(
      'StitchFlow 1.0.0',
    );
  });
});
