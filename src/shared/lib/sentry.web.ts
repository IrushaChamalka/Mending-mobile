import type { ComponentType } from 'react';

/**
 * Web no-op shim for sentry.ts so @sentry/react-native is not bundled on web.
 */
export type AppBreadcrumb =
  | 'login'
  | 'logout'
  | 'session_expired'
  | 'task_accepted'
  | 'photo_captured'
  | 'submission_queued'
  | 'upload_success'
  | 'upload_failure'
  | 'withdrawal_requested'
  | 'password_changed'
  | 'password_reset'
  | 'password_change_required'
  | 'password_initialized';

export type BreadcrumbLevel = 'debug' | 'info' | 'warning' | 'error';

export interface ExceptionContext {
  tags?: Record<string, string | number | boolean | null>;
  extra?: Record<string, unknown>;
  fingerprint?: string[];
}

export function isSentryEnabled(): boolean {
  return false;
}

export function initSentry(): void {
  // No-op on web.
}

export function setSentryUser(_employeeId: string | null): void {
  // No-op on web.
}

export function addSentryBreadcrumb(
  _category: string,
  _message: string,
  _level: BreadcrumbLevel,
  _data?: Record<string, unknown>,
): void {
  // No-op on web.
}

export function captureSentryException(_error: unknown, _context: ExceptionContext = {}): void {
  // No-op on web.
}

export function wrapRootComponent<P extends object>(Component: ComponentType<P>): ComponentType<P> {
  return Component;
}

export function wrapErrorBoundary<P extends object>(Component: ComponentType<P>): ComponentType<P> {
  return Component;
}
