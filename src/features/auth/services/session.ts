import { ApiError } from '@/shared/api/apiError';
import { configureHttpAuth } from '@/shared/api/httpClient';
import { logger } from '@/shared/lib/logger';
import { clearQueryCache } from '@/shared/lib/queryClient';
import { deleteAccessToken, readAccessToken, writeAccessToken } from '@/shared/lib/secureStorage';
import { setSentryUser } from '@/shared/lib/sentry';

import { decodeAccessToken, toSessionUser } from '../data/accessToken';
import { authRepository } from '../data/authRepository';
import { useSessionStore } from '../store/sessionStore';
import type { LoginCredentials, SessionUser, SignOutReason } from '../types';

/**
 * In-memory copy of the access token, so requests never wait on the keychain. The keychain copy is
 * the only persisted one.
 */
let accessToken: string | null = null;
let initialization: Promise<void> | null = null;

/**
 * The credentials of a sign-in that must set its own password first (login said
 * `mustChangePassword`). Memory only, never persisted: the temporary password must not outlive
 * this app run. Cleared once used, and by the next sign-in.
 */
let pendingPasswordChange: LoginCredentials | null = null;

/** What signing in led to. */
export type SignInResult =
  | { status: 'signedIn'; user: SessionUser }
  /** The account still has the admin's temporary password: the set-password screen comes next. */
  | { status: 'mustChangePassword' };

function markSignedIn(user: SessionUser): void {
  useSessionStore.getState().setSignedIn(user);
  setSentryUser(user.employeeId ?? user.id);
}

/**
 * Restores the last session from the keychain. The app does not expire sessions by the device clock:
 * field phones often have a wrong clock, and waiting for the server's 401 keeps cached tasks and
 * queued submissions usable while offline (API_CONTRACT Gap 1).
 */
async function restoreSession(): Promise<void> {
  let token: string | null;
  try {
    token = await readAccessToken();
  } catch (error) {
    logger.warn('Could not read the saved session', { error });
    await deleteAccessToken().catch(() => undefined);
    useSessionStore.getState().setSignedOut('invalid');
    return;
  }

  const claims = token ? decodeAccessToken(token) : null;
  if (token && claims) {
    accessToken = token;
    markSignedIn(toSessionUser(claims));
    return;
  }
  if (token) {
    // Saved but unreadable: discard it rather than send a broken token.
    await deleteAccessToken().catch(() => undefined);
  }
  useSessionStore.getState().setSignedOut(token ? 'invalid' : null);
}

/**
 * Ends the session: forgets the token and all cached server data, which sends the user to sign-in.
 * The upload queue is not touched, so queued submissions upload after the same user signs in again.
 * An explicit sign-out with pending uploads is confirmed and cleared by the Profile screen first.
 */
export async function endSession(reason: SignOutReason): Promise<void> {
  const hadSession = accessToken !== null || useSessionStore.getState().status === 'signedIn';
  // First and synchronous: requests still in flight now see that the session is gone.
  accessToken = null;
  if (!hadSession) return;

  useSessionStore.getState().setSignedOut(reason);
  setSentryUser(null);
  logger.breadcrumb(reason === 'expired' ? 'session_expired' : 'logout');

  const results = await Promise.allSettled([deleteAccessToken(), clearQueryCache()]);
  for (const result of results) {
    if (result.status === 'rejected') {
      logger.warn('Sign-out cleanup failed', { error: result.reason });
    }
  }
}

/**
 * Replaces the session's token with a fresh one for the same user, e.g. the one change-password
 * returns. A token for someone else, or one that cannot be read, is ignored. Resolves to whether
 * it was taken.
 */
export async function adoptAccessToken(token: string): Promise<boolean> {
  const claims = decodeAccessToken(token);
  const user = useSessionStore.getState().user;
  if (!claims || !user || claims.sub !== user.id || accessToken === null) return false;
  try {
    await writeAccessToken(token);
  } catch (error) {
    logger.warn('Could not save the renewed session', { error });
    return false;
  }
  accessToken = token;
  return true;
}

/** Starts a session with a token from the login endpoint. */
async function startSession(token: string): Promise<SessionUser> {
  const claims = decodeAccessToken(token);
  if (!claims) {
    throw new ApiError({
      type: 'server',
      message: 'Sign-in failed because the server sent an unreadable session. Please try again.',
      retryable: false,
    });
  }
  await writeAccessToken(token);
  accessToken = token;
  const user = toSessionUser(claims);
  markSignedIn(user);
  logger.breadcrumb('login', { role: user.role });
  return user;
}

/**
 * Signs in with the form's credentials and starts the session, unless the account still has its
 * temporary password: then the token is dropped and the user sets a password first. Rejects with
 * ApiError.
 */
export async function signIn(credentials: LoginCredentials): Promise<SignInResult> {
  pendingPasswordChange = null;
  const result = await authRepository.login(credentials);
  if (result.mustChangePassword) {
    pendingPasswordChange = { phone: credentials.phone, password: credentials.password };
    logger.breadcrumb('password_change_required');
    return { status: 'mustChangePassword' };
  }
  return { status: 'signedIn', user: await startSession(result.accessToken) };
}

/** A sign-in is waiting for its new password (the set-password screen can continue it). */
export function hasPendingPasswordChange(): boolean {
  return pendingPasswordChange !== null;
}

/** Forgets the waiting sign-in, e.g. when the user goes back to the sign-in form. */
export function cancelPendingPasswordChange(): void {
  pendingPasswordChange = null;
}

/**
 * Sets the user's own password for the sign-in waiting on it, then starts the session with the
 * token the backend returns. Rejects with ApiError; the waiting sign-in stays for another try.
 */
export async function completeFirstPassword(newPassword: string): Promise<SessionUser> {
  const credentials = pendingPasswordChange;
  if (!credentials) {
    throw new ApiError({
      type: 'unauthorized',
      message: 'Sign in again to set your password.',
      retryable: false,
    });
  }
  const token = await authRepository.setFirstPassword(credentials, newPassword);
  pendingPasswordChange = null;
  logger.breadcrumb('password_initialized');
  return startSession(token);
}

/** Connects the HTTP client to the session and restores the last one. Runs once; later calls share the result. */
export function initializeSession(): Promise<void> {
  initialization ??= (async () => {
    configureHttpAuth({
      getAccessToken: () => accessToken,
      // The backend has no refresh endpoint yet (API_CONTRACT Gap 1), so a rejected token ends the session.
      refreshAccessToken: () => Promise.resolve(null),
      onSessionExpired: () => {
        void endSession('expired');
      },
      // A 403 that blocks the whole session (backend 83d287c): deactivated, or password reset by an admin.
      onSessionBlocked: (reason) => {
        void endSession(reason === 'accountInactive' ? 'inactive' : 'passwordReset');
      },
    });
    await restoreSession();
  })();
  return initialization;
}

/** The signed-in user, for code outside React (the upload queue). */
export function getSessionUser(): SessionUser | null {
  return useSessionStore.getState().user;
}

/** Calls `listener` whenever the signed-in user changes (sign-in, sign-out). Returns the unsubscribe function. */
export function subscribeToSessionUser(listener: (user: SessionUser | null) => void): () => void {
  return useSessionStore.subscribe((state, previous) => {
    if (state.user !== previous.user) listener(state.user);
  });
}
