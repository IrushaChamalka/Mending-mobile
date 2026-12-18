/**
 * Every backend path the app calls, matching docs/API_CONTRACT.md (backend branch
 * feature/tecnyne-10-14-2026-TEC9-91 at 38cf43c). Add new paths here, never inline in feature code.
 *
 * `proposed` paths do not exist on the backend yet (API_CONTRACT §9). Only the mock apis answer them,
 * and the screens that use them are hidden by `shared/config/features` against the real backend.
 */
const API = '/api/v1';

function dailyAssignment(assignmentId: string): string {
  return `${API}/orders/daily-assignments/${encodeURIComponent(assignmentId)}`;
}

export const endpoints = {
  auth: {
    mobileLogin: `${API}/auth/mobile/login`,
    /** Replaces the admin-issued temporary password when login says `mustChangePassword`. */
    firstTimePassword: `${API}/auth/first-time-password`,
    /** Signed-in password change; asks for the current password. */
    changePassword: `${API}/auth/change-password`,
    /** Swaps the rotating refresh token for a new pair (backend dev; access tokens last 15 minutes). */
    refresh: `${API}/auth/refresh`,
    /** Revokes this device's refresh session (sign-out). */
    logout: `${API}/auth/logout`,
  },
  profile: {
    employee: `${API}/employee/profile`,
    supervisor: `${API}/supervisor/profile`,
    /** The employee's teams (groups) and each team's supervisor. */
    groups: `${API}/employee/groups`,
    /** Multipart `file`: replaces the signed-in user's own profile picture. */
    picture: `${API}/storage/profile-picture`,
  },
  tasks: {
    myTasks: `${API}/orders/my-tasks`,
    accept: (assignmentId: string): string => `${dailyAssignment(assignmentId)}/accept`,
  },
  submission: {
    uploadPhoto: (assignmentId: string): string => `${dailyAssignment(assignmentId)}/signature`,
    submitWork: (assignmentId: string): string => `${dailyAssignment(assignmentId)}/submit-work`,
  },
  earnings: {
    salary: `${API}/employee/salary`,
    /** Daily allowances (EMPLOYEE only). */
    expenses: `${API}/employee/expenses`,
  },
  proposed: {
    passwordResetRequest: `${API}/auth/mobile/password-reset/request`,
    passwordResetVerify: `${API}/auth/mobile/password-reset/verify`,
    passwordResetComplete: `${API}/auth/mobile/password-reset/complete`,
    withdrawals: `${API}/employee/withdrawals`,
  },
} as const;

const UUID_SEGMENT = /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi;

/** "/api/v1/orders/daily-assignments/<uuid>/accept?x=1" → "/api/v1/orders/daily-assignments/:id/accept". */
export function toEndpointTemplate(url: string): string {
  const path = url.split('?')[0] ?? url;
  return path.replace(UUID_SEGMENT, '/:id');
}
