import Constants from 'expo-constants';

export interface AppInfo {
  /** Display name from app.config.ts. */
  readonly name: string;
  /** Marketing version from app.config.ts, for example "1.0.0". */
  readonly version: string;
  /**
   * The Android build number (versionCode) the build scripts set, or null when the build has none
   * (development builds, and EAS builds, whose counter is not in the app config).
   */
  readonly buildNumber: number | null;
}

export const appInfo: AppInfo = {
  name: Constants.expoConfig?.name ?? 'StitchFlow',
  version: Constants.expoConfig?.version ?? '0.0.0',
  buildNumber: Constants.expoConfig?.android?.versionCode ?? null,
};

/** "StitchFlow 1.0.0 (504832)", or without the build number when there is none. */
export function appVersionLabel(info: AppInfo = appInfo): string {
  const base = `${info.name} ${info.version}`;
  return info.buildNumber === null ? base : `${base} (${info.buildNumber})`;
}
