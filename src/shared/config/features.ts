import { env } from './env';

/**
 * Designed features the backend does not support yet (API_CONTRACT §9). Each is built against its
 * mock api and shown only in mock mode, so a tester using the real backend never sends a request
 * that nothing receives. When the backend ships an endpoint, add the http api and turn the flag on.
 * Other flags switch off a feature that works, until the product owner wants it.
 */
export interface FeatureFlags {
  /** Forgot password → code by SMS → new password (E 1.4–1.6). */
  passwordReset: boolean;
  /** Request a payout, review it, and see it pending (E 5.1–5.4). */
  withdrawalRequests: boolean;
  /**
   * Take a new profile photo and upload it (POST /storage/profile-picture). The route exists, but
   * the upload is turned off everywhere for now at the product owner's request (2026-12-19).
   */
  profilePhotoUpload: boolean;
}

export const features: FeatureFlags = {
  passwordReset: env.useMockApi,
  withdrawalRequests: env.useMockApi,
  profilePhotoUpload: false,
};
