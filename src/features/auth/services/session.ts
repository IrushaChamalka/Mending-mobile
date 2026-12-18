import { ApiError, isApiError } from '@/shared/api/apiError';
import { configureHttpAuth } from '@/shared/api/httpClient';
import { logger } from '@/shared/lib/logger';
import { clearQueryCache } from '@/shared/lib/queryClient';
import {
  deleteAccessToken,
  deleteRefreshToken,
  readAccessToken,
  readRefreshToken,
  writeAccessToken,
  writeRefreshToken,
} from '@/shared/lib/secureStorage';
import { setSentryUser } from '@/shared/lib/sentry';

import { decodeAccessToken, toSessionUser } from '../data/accessToken';
import { authRepository, type SessionTokens } from '../data/authRepository';
import { useSessionStore } from '../store/sessionStore';
import type { LoginCredentials, SessionUser, SignOutReason } from '../types';

/**
 * In-memory copies of the session's tokens, so requests never wait on the keychain. The keychain
 * copies are the only persisted ones. The access token lasts 15 minutes (backend dev); the refresh
 * token renews it and is replaced by every renewal.
 */
let accessToken: string | null = null;
let refreshToken: string | null = null;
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

async function deleteSavedTokens(): Promise<void> {
  await Promise.all([
    deleteAccessToken().catch(() => undefined),
    deleteRefreshToken().catch(() => undefined),
  ]);
}

/**
 * Saves the session's tokens. The refresh token goes first: if the app dies between the two writes,
 * the saved access token is the older one, and the next 401 renews it with the newer refresh token.
 */
async function saveTokens(tokens: SessionTokens): Promise<void> {
  if (tokens.refreshToken === null) await deleteRefreshToken();
  else await writeRefreshToken(tokens.refreshToken);
  await writeAccessToken(tokens.accessToken);
}

/**
 * Restores the last session from the keychain. The app does not expire sessions by the device clock:
 * field phones often have a wrong clock, and waiting for the server's 401 (then renewing with the
 * refresh token) keeps cached tasks and queued submissions usable while offline.
 */
async function restoreSession(): Promise<void> {
  let token: string | null;
  let savedRefreshToken: string | null;
  try {
    [token, savedRefreshToken] = await Promise.all([readAccessToken(), readRefreshToken()]);
  } catch (error) {
    logger.warn('Could not read the saved session', { error });
    await deleteSavedTokens();
    useSessionStore.getState().setSignedOut('invalid');
    return;
  }

  const claims = token ? decodeAccessToken(token) : null;
  if (token && claims) {
    accessToken = token;
    refreshToken = savedRefreshToken;
    markSignedIn(toSessionUser(claims));
    return;
  }
  if (token || savedRefreshToken) {
    // Saved but unreadable: discard it rather than send a broken token.
    await deleteSavedTokens();
  }
  useSessionStore.getState().setSignedOut(token ? 'invalid' : null);
}

/**
 * Renews the session after a 401 (POST /auth/refresh). Resolves to the new access token, or null
 * when the server refused the refresh token (expired, revoked, or the session was signed out
 * elsewhere), which ends the session. Rejects when the renewal could not be tried (offline, server
 * fault); the session is kept and the next 401 tries again. The HTTP client runs one at a time.
 */
async function renewSession(): Promise<string | null> {
  const spent = refreshToken;
  const user = useSessionStore.getState().user;
  if (spent === null || user === null || accessToken === null) return null;

  let tokens: SessionTokens;
  try {
    tokens = await authRepository.refresh(spent);
  } catch (error) {
    // Replaced meanwhile (change password, a new sign-in): the newer token stands.
    if (refreshToken !== spent) return accessToken;
    if (isApiError(error) && (error.type === 'unauthorized' || error.type === 'forbidden')) {
      logger.breadcrumb('session_renewal_refused');
      return null;
    }
    throw error;
  }

  // The session ended or changed while the renewal was in flight.
  if (refreshToken !== spent) return accessToken;
  const claims = decodeAccessToken(tokens.accessToken);
  if (!claims || claims.sub !== user.id) return null;

  accessToken = tokens.accessToken;
  refreshToken = tokens.refreshToken;
  try {
    await saveTokens(tokens);
  } catch (error) {
    // The in-memory pair keeps working for this run of the app.
    logger.warn('Could not save the renewed session', { error });
  }
  logger.breadcrumb('session_renewed');
  return tokens.accessToken;
}

/**
 * Ends the session: forgets the token and all cached server data, which sends the user to sign-in.
 * The upload queue is not touched, so queued submissions upload after the same user signs in again.
 * An explicit sign-out with pending uploads is confirmed and cleared by the Profile screen first.
 */
export async function endSession(reason: SignOutReason): Promise<void> {
  const hadSession = accessToken !== null || useSessionStore.getState().status === 'signedIn';
  const endedTokens = { accessToken, refreshToken };
  // First and synchronous: requests still in flight now see that the session is gone.
  accessToken = null;
  refreshToken = null;
  if (!hadSession) return;

  useSessionStore.getState().setSignedOut(reason);
  setSentryUser(null);
  logger.breadcrumb(reason === 'expired' ? 'session_expired' : 'logout');

  if (reason === 'signedOut' && endedTokens.accessToken && endedTokens.refreshToken) {
    // Best effort, never awaited: signing out works offline, and the server's refresh session
    // expires on its own if this request never arrives.
    authRepository
      .logout(endedTokens.refreshToken, endedTokens.accessToken)
      .catch(() => logger.breadcrumb('logout_not_sent'));
  }

  const results = await Promise.allSettled([
    deleteAccessToken(),
    deleteRefreshToken(),
    clearQueryCache(),
  ]);
  for (const result of results) {
    if (result.status === 'rejected') {
      logger.warn('Sign-out cleanup failed', { error: result.reason });
    }
  }
}

/**
 * Replaces the session's tokens with fresh ones for the same user: the ones change-password
 * returns. On backend dev that call revokes every other session, so this must happen before the
 * next request. Tokens for someone else, or ones that cannot be read, are ignored. Resolves to
 * whether they were taken.
 */
export async function adoptSessionTokens(tokens: SessionTokens): Promise<boolean> {
  const claims = decodeAccessToken(tokens.accessToken);
  const user = useSessionStore.getState().user;
  if (!claims || !user || claims.sub !== user.id || accessToken === null) return false;
  // In memory first and synchronously, so requests from now on use the new session.
  accessToken = tokens.accessToken;
  refreshToken = tokens.refreshToken ?? refreshToken;
  try {
    await saveTokens({ accessToken: tokens.accessToken, refreshToken });
  } catch (error) {
    logger.warn('Could not save the renewed session', { error });
  }
  return true;
}

/** Starts a session with the tokens from the login endpoint. */
async function startSession(tokens: SessionTokens): Promise<SessionUser> {
  const token = tokens.accessToken;
  const claims = decodeAccessToken(token);
  if (!claims) {
    throw new ApiError({
      type: 'server',
      message: 'Sign-in failed because the server sent an unreadable session. Please try again.',
      retryable: false,
    });
  }
  await saveTokens(tokens);
  accessToken = token;
  refreshToken = tokens.refreshToken;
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
  return { status: 'signedIn', user: await startSession(result) };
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
  const tokens = await authRepository.setFirstPassword(credentials, newPassword);
  pendingPasswordChange = null;
  logger.breadcrumb('password_initialized');
  return startSession(tokens);
}

/** Connects the HTTP client to the session and restores the last one. Runs once; later calls share the result. */
export function initializeSession(): Promise<void> {
  initialization ??= (async () => {
    configureHttpAuth({
      getAccessToken: () => accessToken,
      // A 401 renews the 15-minute access token with the refresh token; a refused renewal ends the session.
      refreshAccessToken: renewSession,
      onSessionExpired: () => {
        void endSession('expired');
      },
      // A 403 that blocks the whole session: deactivated, or password reset by an admin.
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
