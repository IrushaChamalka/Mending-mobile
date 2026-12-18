#!/usr/bin/env node
/**
 * Checks that every backend route the app calls exists on a deployed server, without signing in.
 *
 *   node scripts/check-deployed-api.mjs [baseUrl]      (default: http://3.88.233.218:3000)
 *
 * How it decides: Nest answers an unknown route with `404 Cannot <METHOD> <path>` before any guard
 * runs, so a protected route that exists answers `401` to a request without a token. The public
 * auth routes get deliberately invalid input (a made-up identifier, an empty body, no refresh
 * token), so no account or session is touched; they count toward the login and refresh rate
 * limits, so the script sends one request each. Nothing is created or changed on the server.
 *
 * Paths mirror src/shared/api/endpoints.ts (keep them in step). Exit code 1 when a route the app
 * uses is missing or answers something unexpected.
 */

const baseUrl = (process.argv[2] ?? 'http://3.88.233.218:3000').replace(/\/+$/, '');
const API = '/api/v1';
/** A well-formed UUID v4 that matches no row. */
const SAMPLE_ID = '00000000-0000-4000-8000-000000000000';
const dailyAssignment = `${API}/orders/daily-assignments/${SAMPLE_ID}`;

/**
 * kind: `app` (the app calls it: must exist), `proposed` (mock-only feature: reported, expected
 * missing), `marker` (tells which backend commit is deployed).
 */
const CHECKS = [
  { kind: 'app', name: 'Health check', method: 'GET', path: '/', expect: [200] },
  {
    kind: 'app',
    name: 'Mobile login',
    method: 'POST',
    path: `${API}/auth/mobile/login`,
    body: { phone: 'probe.nonexistent@example.invalid', password: 'probe-check-only' },
    expect: [401],
    expectMessage: 'Incorrect mobile number or password.',
  },
  {
    kind: 'app',
    name: 'First-time password',
    method: 'POST',
    path: `${API}/auth/first-time-password`,
    body: {},
    expect: [400],
    expectMessage: 'New password must be at least 8 characters long',
  },
  {
    kind: 'app',
    name: 'Refresh session (backend dev)',
    method: 'POST',
    path: `${API}/auth/refresh`,
    body: {},
    expect: [401],
    expectMessage: 'Refresh token is required',
  },
  {
    kind: 'app',
    name: 'Sign out (backend dev)',
    method: 'POST',
    path: `${API}/auth/logout`,
    body: {},
    expect: [401],
  },
  {
    kind: 'app',
    name: 'Change password',
    method: 'POST',
    path: `${API}/auth/change-password`,
    body: {},
    expect: [401],
  },
  {
    kind: 'app',
    name: 'Employee profile',
    method: 'GET',
    path: `${API}/employee/profile`,
    expect: [401],
  },
  {
    kind: 'app',
    name: 'Supervisor profile',
    method: 'GET',
    path: `${API}/supervisor/profile`,
    expect: [401],
  },
  {
    kind: 'app',
    name: 'Teams and supervisors',
    method: 'GET',
    path: `${API}/employee/groups`,
    expect: [401],
  },
  {
    kind: 'app',
    name: 'Profile picture upload',
    method: 'POST',
    path: `${API}/storage/profile-picture`,
    expect: [401],
  },
  { kind: 'app', name: 'My tasks', method: 'GET', path: `${API}/orders/my-tasks`, expect: [401] },
  {
    kind: 'app',
    name: 'Accept task',
    method: 'PATCH',
    path: `${dailyAssignment}/accept`,
    expect: [401],
  },
  {
    kind: 'app',
    name: 'Upload photo (signature)',
    method: 'POST',
    path: `${dailyAssignment}/signature`,
    expect: [401],
  },
  {
    kind: 'app',
    name: 'Submit work',
    method: 'POST',
    path: `${dailyAssignment}/submit-work`,
    body: {},
    expect: [401],
  },
  { kind: 'app', name: 'Salary', method: 'GET', path: `${API}/employee/salary`, expect: [401] },
  {
    kind: 'app',
    name: 'Daily allowances',
    method: 'GET',
    path: `${API}/employee/expenses`,
    expect: [401],
  },
  {
    kind: 'proposed',
    name: 'Password reset: request',
    method: 'POST',
    path: `${API}/auth/mobile/password-reset/request`,
    body: {},
    expect: [404],
  },
  {
    kind: 'proposed',
    name: 'Password reset: verify',
    method: 'POST',
    path: `${API}/auth/mobile/password-reset/verify`,
    body: {},
    expect: [404],
  },
  {
    kind: 'proposed',
    name: 'Password reset: complete',
    method: 'POST',
    path: `${API}/auth/mobile/password-reset/complete`,
    body: {},
    expect: [404],
  },
  {
    kind: 'proposed',
    name: 'Withdrawals',
    method: 'GET',
    path: `${API}/employee/withdrawals`,
    expect: [404],
  },
  {
    kind: 'marker',
    name: 'Sign out everywhere (added on dev)',
    method: 'POST',
    path: `${API}/auth/logout-all`,
    body: {},
    expect: [401],
  },
  {
    kind: 'marker',
    name: 'Notifications (added in 83d287c)',
    method: 'GET',
    path: `${API}/notifications`,
    expect: [401],
  },
  {
    kind: 'marker',
    name: 'Employee submit-work alias (removed in 83d287c)',
    method: 'POST',
    path: `${API}/employee/assignments/${SAMPLE_ID}/submit-work`,
    body: {},
    expect: [404],
  },
  {
    kind: 'marker',
    name: 'Employee daily allowances (added in 38cf43c)',
    method: 'GET',
    path: `${API}/employee/expenses`,
    expect: [401],
  },
];

function messagesOf(body) {
  if (body && typeof body === 'object' && 'message' in body) {
    return Array.isArray(body.message) ? body.message : [String(body.message)];
  }
  return typeof body === 'string' ? [body] : [];
}

async function probe(check) {
  const init = {
    method: check.method,
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  };
  if (check.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(check.body);
  }
  try {
    const response = await fetch(`${baseUrl}${check.path}`, init);
    const text = await response.text();
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {
      // plain text (the health check)
    }
    const messages = messagesOf(body);
    const routeMissing = response.status === 404 && messages.some((m) => m.startsWith('Cannot '));
    const statusOk = check.expect.includes(response.status);
    const messageOk =
      check.expectMessage === undefined || messages.some((m) => m.includes(check.expectMessage));
    return { status: response.status, messages, routeMissing, ok: statusOk && messageOk };
  } catch (error) {
    return {
      status: null,
      messages: [String(error?.cause?.code ?? error?.message ?? error)],
      routeMissing: false,
      ok: false,
    };
  }
}

function verdict(check, result) {
  if (result.status === null) return 'UNREACHABLE';
  if (check.kind === 'proposed')
    return result.routeMissing ? 'not built (expected)' : 'EXISTS NOW: wire it up';
  if (check.kind === 'marker') return result.ok ? 'as expected' : 'differs';
  if (result.routeMissing) return 'MISSING';
  return result.ok ? 'hit' : 'UNEXPECTED';
}

const results = [];
for (const check of CHECKS) {
  // Sequential on purpose: gentle on the server and on the login rate limit.
  results.push({ check, result: await probe(check) });
}

console.log(`Deployed API check: ${baseUrl}  (${new Date().toISOString()})\n`);
console.log('| Kind | Endpoint | Method | Status | Result | Server message |');
console.log('| --- | --- | --- | --- | --- | --- |');
for (const { check, result } of results) {
  const message = result.messages.join('; ').slice(0, 110).replace(/\|/g, '\\|');
  console.log(
    `| ${check.kind} | ${check.name}: \`${check.path.replace(SAMPLE_ID, ':id')}\` | ${check.method} | ${result.status ?? '—'} | ${verdict(check, result)} | ${message} |`,
  );
}

const failures = results.filter(({ check, result }) => check.kind === 'app' && !result.ok);
const markers = results.filter(({ check }) => check.kind === 'marker');
// The first marker is only on dev; the next two separate 83d287c from older builds.
const onDev = markers[0]?.result.ok === true;
const on83 = markers.slice(1, 3).every(({ result }) => result.ok);
console.log(
  `\nApp routes: ${results.filter(({ check }) => check.kind === 'app').length - failures.length} hit, ${failures.length} failed.`,
);
console.log(
  `Deployed build looks like ${onDev ? 'backend dev (refresh tokens)' : on83 ? '83d287c or later, before dev' : 'an older commit than 83d287c'}.`,
);
process.exitCode = failures.length > 0 ? 1 : 0;
