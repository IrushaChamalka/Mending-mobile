# API contract: StitchFlow mobile ↔ mending backend

**Source of truth:** backend branch **`dev`**, commit **`827fb5d` (2026-12-18)**, read with `git -C ../backend show dev:<path>` (`backend/`'s working tree is on `dev`). **§16 lists what `dev` changed since `83d287c` and how the app follows it; where §16 and an earlier section disagree, §16 wins.** `dev` contains TEC9-91 (`83d287c` is the merge base). §15 lists what `83d287c` changed; §14 what `38cf43c` changed since `a3d3272`, the commit the app was first built against. The contract before that was read from `origin/check/branch-91.5` (§13). The responses in `../backend-local/samples/` were captured from `a3d3272` and are **not** refreshed; the newer shapes below were read from the code.

**Designs:** the employee screens in `../UI/employee-figma-ui/` (E 1.1–E 6.1). Several designed features have no endpoint on this branch or any other (§9, Gaps 19–25); the app builds them against mocks behind `src/shared/config/features.ts` and their **proposed** endpoints are in §12.

This contract was derived from the code itself (controllers, DTOs, services, guards, Prisma schema). The backend's own `API_DOCUMENTATION.md` and the two `api_endpoints_documentation*.csv` catalogs predate the mobile endpoints (they still show a placeholder task shape and no `mobile/login`), so they are secondary. **There is no OpenAPI/Swagger spec** (`@nestjs/swagger` is not a dependency) and no type generator is used: DTO types and zod schemas are hand-written in each feature's `data/` folder.

Secrets (JWT secret, database URL, AWS keys, seed passwords) are intentionally not reproduced here.

---

## 1. Backend at a glance

| Item                       | Value                                                                                                                                                                                                                                                                            |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language / framework       | TypeScript (ESM) on **NestJS 12**, Express adapter                                                                                                                                                                                                                               |
| Database                   | **PostgreSQL 16** via **Prisma 7** (`@prisma/adapter-pg`)                                                                                                                                                                                                                        |
| Auth                       | **JWT** (`@nestjs/jwt` + `passport-jwt`), bcrypt password hashes                                                                                                                                                                                                                 |
| File storage               | **AWS S3** (`@aws-sdk/client-s3`), or local disk with `STORAGE_DRIVER=local` (served under `/uploads`, see §6.1); uploads go through the API, never direct-to-S3                                                                                                                 |
| Validation                 | `class-validator` through a global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`                                                                                                                                                            |
| Default port               | **3000** (`PORT` env), bound to `0.0.0.0`, so a phone on the same Wi-Fi can reach it                                                                                                                                                                                             |
| Path prefix                | No global prefix; every controller declares `api/v1/...`                                                                                                                                                                                                                         |
| CORS                       | Requests **without** an `Origin` header (native apps) are always allowed                                                                                                                                                                                                         |
| Rate limiting / versioning | `@nestjs/throttler` with an app guard: `THROTTLE_LIMIT` per `THROTTLE_TTL` globally, and `THROTTLE_AUTH_LIMIT` (default 5) per minute on every `/auth/*` login, with a block duration. The signature upload is limited to 10 per minute. No API versioning beyond the `v1` path. |
| Health check               | `GET /` returns the plain string `Hello World!` (used by the Docker healthcheck)                                                                                                                                                                                                 |

### 1.1 Running it locally

Prerequisites: Node 20+, npm, Docker (for Postgres). Photo upload additionally needs an S3 bucket and credentials; without them the signature endpoint returns `500 AWS S3 is not configured on this server…` while everything else works.

```bash
cd backend
cp .env.example .env            # fill in DATABASE_URL, JWT_SECRET, AWS_* (names listed below)
npm install
docker compose up -d postgres   # Postgres 16 on port 5432 (POSTGRES_PORT)
npm run db:generate
npm run db:push                 # or: npm run db:migrate
npm run db:seed                 # default accounts, services, demo customers, orders, assignments
npm run start:dev               # http://localhost:3000
```

`./run.sh` (or `run.bat`) does all of the above in one go. Environment variable **names** used by the backend: `PORT`, `NODE_ENV`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`, `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `AWS_REGION`, `AWS_S3_BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_CUSTOM_DOMAIN`, `CORS_ALLOWED_ORIGINS`.

For mobile testing, use `../backend-local/` instead: a runnable export of this branch with Postgres on port 5433, an S3 mock on 9090, raised throttle limits, and a re-runnable mobile seed (`npm run db:seed:mobile`). Its `LOCAL_DEVELOPMENT.md` has the commands and test accounts, and `samples/` holds the responses this contract was checked against.

---

## 2. Conventions

### 2.1 Success envelope

Every JSON response is wrapped by a global `ResponseInterceptor`:

```jsonc
{
  "success": true,
  "statusCode": 200, // the HTTP status
  "message": "Success", // or a controller-provided message
  "data": {}, // payload: object, array, or null
  "timestamp": "2026-10-20T12:00:00.000Z",
}
```

Unwrapping rule the app must implement (`shared/api/httpClient`): **always read `data`.** When a controller returns an object that has a string `message` property, the interceptor lifts that string into the envelope and removes it from the payload; if the object also has a `data` property that becomes `data`, otherwise the remaining properties become `data` (or `null` when nothing is left). This is why login returns `data: { accessToken, tokenType, expiresIn, user }` and signature upload returns `data: { url }`.

### 2.2 Error envelope

Every failure is formatted by a global `AllExceptionsFilter`:

```jsonc
{
  "success": false,
  "statusCode": 400,
  "message": "…", // string, OR string[] for validation failures
  "error": "Bad Request", // HTTP error name, or null
  "timestamp": "2026-10-20T12:00:00.000Z",
}
```

`message` is an **array of strings** for `class-validator` failures (one entry per violated constraint, no field keys; see §7 for how the app maps them to fields) and a plain string otherwise. Non-HTTP exceptions become `500 Internal server error`; Prisma errors are mapped to `409` (unique constraint), `400` (foreign key) or `404 Record not found`.

Status codes and the exact messages the app may receive on the endpoints it uses:

| Status | Message (exact)                                                                                                                | Where                                                                                 |
| ------ | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| 400    | `["Mobile number is required", "Password must be at least 6 characters", …]`                                                   | login validation                                                                      |
| 400    | `["acceptedQuantity cannot be negative", "serviceId must be a valid UUID", "property completedQuantity should not exist", …]`  | submit-work validation (`forbidNonWhitelisted` rejects unknown properties)            |
| 400    | `Total accepted quantity across submitted catalog items must be greater than 0.`                                               | submit-work on an ORDER task with no pieces                                           |
| 400    | `Cannot submit work for future assignment date (YYYY-MM-DD). …` / `Cannot upload signature proof for future assignment date …` | submit-work / signature before the task's day (Asia/Colombo)                          |
| 400    | `Customer signature proof image is required to submit daily work. …`                                                           | submit-work with no photo uploaded (ORDER, and SAMPLE on this route: Gap 28)          |
| 400    | `This assignment has already been reviewed and approved. It cannot be resubmitted.`                                            | submit-work on a REVIEWED ORDER task                                                  |
| 401    | `Current password does not match.`                                                                                             | change-password: wrong current password (a 401 that is **not** a session end, Gap 31) |
| 401    | `Temporary password does not match.` / `Account not found.`                                                                    | first-time-password                                                                   |
| 403    | `New password must be different from current password.` / `New password cannot be identical to the temporary password.`        | change-password / first-time-password                                                 |
| 403    | `Password has already been initialized. …`                                                                                     | first-time-password on an account without `mustChangePassword`                        |
| 400    | `Validation failed (uuid v 4 is expected)`                                                                                     | any `:assignmentId` that is not a UUID v4                                             |
| 400    | `Cannot accept task with status SUBMITTED`                                                                                     | accept when status is not ASSIGNED / ACCEPTED / IN_PROGRESS                           |
| 400    | `You are not authorized to submit work for this assignment`                                                                    | submit-work by a different employee (note: 400, not 403)                              |
| 400    | `File is required in "file" form field`                                                                                        | signature upload without the multipart field                                          |
| 400    | `Invalid file type 'image/heic'. Allowed types: image/jpeg, image/png, image/webp, image/gif, image/svg+xml`                   | signature upload                                                                      |
| 400    | `File size exceeds limit of 5.0 MB`                                                                                            | signature upload                                                                      |
| 401    | `Incorrect mobile number or password.`                                                                                         | login: unknown identifier or wrong password                                           |
| 401    | `Your account is inactive. Please contact your supervisor.`                                                                    | login: `isActive === false`                                                           |
| 401    | `Authentication token is missing or invalid`                                                                                   | protected route: missing, malformed or **expired** Bearer token                       |
| 401    | `User account is invalid or deactivated` / `Account is invalid or deactivated`                                                 | protected route: token valid but the user was deleted or deactivated since login      |
| 403    | `Access denied: Required role [EMPLOYEE], user has role [SUPERVISOR]`                                                          | role guard                                                                            |
| 403    | `You are not authorized to accept this assignment`                                                                             | accept by a different employee                                                        |
| 403    | `You are not authorized to upload signature for this assignment`                                                               | signature upload by a different employee                                              |
| 404    | `Daily assignment "<uuid>" not found`                                                                                          | accept / signature / submit-work                                                      |
| 404    | `Employee not found` / `Supervisor not found`                                                                                  | profile                                                                               |
| 404    | `Record not found`                                                                                                             | Prisma P2025                                                                          |
| 409    | `Unique constraint violation on field: …` / `Mobile number '…' is already registered`                                          | profile update                                                                        |
| 500    | `Internal server error` / `AWS S3 is not configured on this server…` / `S3 upload failed: …`                                   | unexpected errors, S3 not configured, S3 failure                                      |

Mapping to the app's `ApiError` type (implemented in phase 5): no response → `network` or `timeout`; 401 on `/auth/mobile/login` → `unauthorized` with the server message shown verbatim (both strings match the Figma copy); 401 anywhere else → `unauthorized` (session ended, force logout); 403 → `forbidden`; 400 with `string[]` → `validation` with field errors; 400 with a string, and 409 → `validation` without field errors; 404 → `notFound`; ≥ 500 → `server`.

### 2.3 Authentication header

Protected routes require `Authorization: Bearer <accessToken>`. Requests with JSON bodies send `Content-Type: application/json`; the signature upload sends `multipart/form-data` (let the HTTP client set the boundary).

### 2.4 Dates and time zone

- All `DateTime` fields are serialized as ISO 8601 in **UTC** with a `Z` suffix, for example `2026-10-20T14:30:00.000Z`. Display them in device local time with dayjs.
- `assignmentDate` is a Postgres `DATE` column serialized as midnight UTC, for example `2026-10-20T00:00:00.000Z`. Treat it as a **calendar date**: take the first ten characters and never convert it to local time, or users west of UTC will see the previous day.
- The optional `date` query parameter must be `YYYY-MM-DD`. It is parsed with `new Date(value)` (UTC midnight) and compared for equality with `assignmentDate`, so the app should send its **local** calendar date. An unparseable value is not validated and produces a `500`.
- The `date` property echoed in the my-tasks response is the server's current UTC date when no parameter was sent; it is informational only.

### 2.5 Identifiers

Primary keys are UUID v4 strings (`id`). Users also have a human-readable `userId` such as `user00002` (this is the "employee ID" shown in the app). Route parameters named `:assignmentId` / `:id` are validated as UUID v4.

---

## 3. Authentication

### 3.1 Login

**`POST /api/v1/auth/mobile/login`** · public

The one login endpoint the app uses. It accepts a mobile number, a `userId`, or an email in the single `phone` field and works for every role.

Request body (`MobileLoginDto`):

| Field      | Type   | Rules                                                                     |
| ---------- | ------ | ------------------------------------------------------------------------- |
| `phone`    | string | required, non-empty (`Mobile number is required`)                         |
| `password` | string | required, **min 6 characters** (`Password must be at least 6 characters`) |

Identifier matching, in order: whitespace is stripped, then the server looks for a `User` (SUPERVISOR / EMPLOYEE) whose `phone` is one of the generated variants, or whose `userId` or `email` equals the value exactly; if none, it looks for an `Admin` by phone variants, `userName`, `adminId` or `email`. Phone variants are generated for Sri Lankan numbers only:

| Typed          | Also tried                   |
| -------------- | ---------------------------- |
| `+94771234567` | `0771234567`, `771234567`    |
| `0771234567`   | `+94771234567`, `771234567`  |
| `771234567`    | `+94771234567`, `0771234567` |

So the app can send exactly what the user typed (spaces removed) and let the server normalise. The design shows a fixed `+94` prefix; the app sends `+94` + the national digits, which the server matches directly. Non-Sri-Lankan seed accounts (for example `+1234567890`) must be typed in full, including the `+`. Anything that is not a number (an employee ID or email) is sent as typed; the field opens the phone keypad, so in practice that means a pasted value.

Response `200`:

```jsonc
{
  "success": true,
  "statusCode": 200,
  "message": "EMPLOYEE login successful",
  "data": {
    "accessToken": "<jwt>",
    "tokenType": "Bearer",
    "expiresIn": "7d",
    "mustChangePassword": false, // true: the admin's temporary password is still set (§3.5)
    "user": {
      "id": "e0f76534-…", // uuid, the JWT subject
      "userId": "user00002", // employee ID shown in the app
      "role": "EMPLOYEE", // EMPLOYEE | SUPERVISOR | ADMIN | SUPERADMIN
      "name": "Kasun Fernando",
      "phone": "+94771234567",
      "imageUrl": null,
      "age": 28,
      "nic": "199612345678",
      "gender": "Male",
      "isActive": true,
      "email": "kasun.fernando@example.com",
      "createdById": "c8d54312-…",
      "createdAt": "2026-10-05T11:00:00.000Z",
      "updatedAt": "2026-10-05T11:00:00.000Z",
      "mustChangePassword": false,
      "passwordChangedAt": null,
      "accNumber": null,
      "accHolder": null,
      "bank": null,
      "branch": null, // bank details (Gap 34)
      "userType": "STAFF", // always STAFF since 38cf43c (admins and staff share the users table)
    },
  },
  "timestamp": "…",
}
```

`user` is the full database row minus `password`; admin rows have `adminId`, `userName`, `companyName`, `responsiblePerson` instead of `userId`, `age`, `gender`. Every field other than `id`, `role`, `isActive`, `userType` is nullable.

Errors: `400` validation array; `401 Incorrect mobile number or password.`; `401 Your account is inactive. Please contact your supervisor.`; `403 Mobile application access is strictly restricted to Employees and Supervisors.` (admin accounts).

Since `38cf43c` the `phone` in `user` is normalised to the national form (`0771234567`), and lookups try every Sri Lankan form (`+94…`, `94…`, `0094…`, `0…`, national digits) as well as `userId`, `userName` and `email`.

### 3.2 Token

(Claims since `38cf43c` also include `mustChangePassword`; the app does not read it.)

- Signed HS256 JWT. Lifetime comes from `JWT_EXPIRES_IN`, default **7 days**; the login response echoes it as `expiresIn: "7d"`.
- Claims: `sub` (user uuid), `role`, `userId`, `phone`, `adminId`, `userName` (the last two only for admins), plus standard `iat` and `exp`. The app decodes the payload (no signature check) for identity only: `sub`, `role`, `userId`, `phone`. It does not expire sessions by the device clock (see Gap 1).
- **No refresh token and no refresh endpoint.** When the token expires every protected call returns `401 Authentication token is missing or invalid`; the app must log out and ask the user to sign in again.
- **No logout endpoint and no revocation list.** Logout is purely client-side (delete the token). Deactivating an account (`isActive = false`) does revoke access: `JwtStrategy.validate()` re-reads the user on every request and returns `401 User account is invalid or deactivated`.

### 3.3 Other login endpoints (not used by the app)

`POST /api/v1/auth/staff/login` (aliases `employee/login`, `supervisor/login`) matches `phone` exactly with no normalisation and returns `{ accessToken, user }` without `tokenType`/`expiresIn`/`userType`; `admin/login` and `superadmin/login` take `userName`. The app uses `mobile/login` only.

### 3.4 Roles

`SUPERADMIN`, `ADMIN` (table `admins`), `SUPERVISOR`, `EMPLOYEE` (table `users`). Which of the app's endpoints each role may call:

| Endpoint                                           | EMPLOYEE | SUPERVISOR | ADMIN / SUPERADMIN |
| -------------------------------------------------- | :------: | :--------: | :----------------: |
| `GET /orders/my-tasks`                             |    ✔     |     ✔      |         ✔          |
| `PATCH /orders/daily-assignments/:id/accept`       |    ✔     |     ✔      |         ✔          |
| `POST /orders/daily-assignments/:id/signature`     |    ✔     |     ✔      |         ✔          |
| `POST /orders/daily-assignments/:id/submit-work`   |    ✔     |     ✔      |         ✔          |
| `GET /employee/profile`, `PATCH /employee/profile` |    ✔     |     ✗      |         ✗          |
| `GET /employee/salary`                             |    ✔     |     ✗      |         ✗          |
| `PATCH /orders/daily-assignments/:id/reject`       |    ✔     |     ✔      |         ✔          |
| `GET /supervisor/profile`                          |    ✗     |     ✔      |         ✗          |
| `GET /admin/profile`, `GET /superadmin/profile`    |    ✗     |     ✗      |      ✔ (own)       |

Assignments are only ever created for users with role `EMPLOYEE`, and the profile, salary and earnings endpoints are EMPLOYEE-only. **The app is employee-only:** when the login response's `user.role` is anything else, it starts no session and shows "This app is for employees. Supervisors and admins use the web dashboard." in the sign-in alert. (So the supervisor `403` on `/employee/salary` described in `Mobile_App_Update_Guide_Backend_Sync.md` cannot happen in this app.)

Added in `38cf43c`: `POST /auth/first-time-password` (public), `POST /auth/change-password` (any signed-in role), `GET /employee/expenses` (EMPLOYEE), and `GET /services` now admits EMPLOYEE (active services only).

### 3.5 First-time password

New accounts, and accounts whose password an admin resets, get `mustChangePassword: true` (`AdminService`). Login still succeeds and returns a working token: **the backend enforces nothing** (Gap 29). The app enforces it: when login says `mustChangePassword`, it drops the token and opens **Set your password** (the E 1.6 layout); the typed identifier and temporary password stay in memory only.

**`POST /api/v1/auth/first-time-password`** · public · shares the login rate limit

| Field               | Type   | Rules                                                                                |
| ------------------- | ------ | ------------------------------------------------------------------------------------ |
| `phoneOrUserId`     | string | required; matched like login (phone forms, `userId`, `email`)                        |
| `temporaryPassword` | string | required; must match the current password                                            |
| `newPassword`       | string | required, **min 8** (`New password must be at least 8 characters long`), ≠ temporary |

Response `200`: the login shape (§3.1) with `mustChangePassword: false` and a fresh token, which the app uses to start the session. Errors: `401 Account not found.`, `401 Temporary password does not match.`, `401 Your account is inactive…`, `403 Password has already been initialized…`, `403 New password cannot be identical to the temporary password.` (shown on the new-password field).

---

## 4. Current user

**`GET /api/v1/employee/profile`** · Bearer · role EMPLOYEE
**`GET /api/v1/supervisor/profile`** · Bearer · role SUPERVISOR (identical shape)

Response `data`:

```jsonc
{
  "id": "e0f76534-…",
  "userId": "user00002",
  "name": "Kasun Fernando",
  "phone": "+94771234567",
  "role": "EMPLOYEE",
  "imageUrl": null,
  "age": 28,
  "nic": "199612345678",
  "gender": "Male",
  "email": "kasun.fernando@example.com",
  "isActive": true,
  "createdAt": "2026-10-05T11:00:00.000Z",
  "createdBy": {
    "id": "…",
    "adminId": "admin00001",
    "companyName": "Mending Corp",
    "userName": "admin",
  }, // nullable
}
```

Errors: `401`, `403` (wrong role), `404 Employee not found`. **On `38cf43c` both profile endpoints answer `500`**: they still select `createdBy.adminId`, a column that no longer exists on the unified `User` model (Gap 30). The app's profile falls back to the employee ID and phone from the token until this is fixed.

The app picks the path from the `role` stored at login. There is no role-agnostic "me" endpoint (Gap 3). Profile (E 6.1) shows `name`, `userId` (as Employee ID), `phone`, `age` and `gender`. The design's Team and Supervisor rows are not in this payload, and an employee may not call the groups endpoints (Gap 20), so the app leaves them out.

### 4.2 Change password

**`POST /api/v1/auth/change-password`** · Bearer · any role · not rate limited · body `ChangePasswordDto`:

| Field             | Type   | Rules                                                                              |
| ----------------- | ------ | ---------------------------------------------------------------------------------- |
| `currentPassword` | string | required (`Current password is required`)                                          |
| `newPassword`     | string | required, **min 8** (`New password must be at least 8 characters long`), ≠ current |

The backend checks the current password, stores the new hash, and clears `mustChangePassword`. It answers `{ message: "Password changed successfully." }`, which the response interceptor turns into **`data: null`**; the app's schema accepts `null`.

Errors and where the app shows them: `400` validation array (by prefix: `Current password` → Current password field, `New password` → New password field); **`401 Current password does not match.`** → Current password field, and the session is **not** ended (the app maps this exact message with a `credentialErrorMap`, so only token failures sign out; Gap 31); `403 New password must be different from current password.` → New password field (the form also checks this before sending).

The app used `PATCH /api/v1/employee/profile` with `{ password }` until `38cf43c`. That route still works (min 6, no current-password check, does not clear `mustChangePassword`), but the app no longer uses it.

---

## 5. Tasks (daily assignments)

### 5.1 Model

A task in the app is an **`OrderDailyAssignment`** row (one employee, one order, one calendar day; since `38cf43c` it may cover several order lines through its items) or a **`QuotationSampleJob`** (`taskType: "SAMPLE"`, a quotation's sample work). Prisma model of the first (table `order_daily_assignments`, as of `38cf43c`):

| Field                                         | Type                         | Notes                                                                                                                 |
| --------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `id`                                          | uuid                         | the app's task id (`assignmentId` in the list)                                                                        |
| `prdNumber`                                   | string, nullable             | production reference `PRD-YYYYMMDD-NNN`, unique                                                                       |
| `orderId`, `employeeId`                       | uuid                         | relations; unique on `(orderId, employeeId, assignmentDate)`                                                          |
| `orderLineId`                                 | uuid, **nullable**           | null on a multi-catalog assignment                                                                                    |
| `assignmentDate`                              | date                         | the working day; the app's due date                                                                                   |
| `dailyExpenseId`                              | uuid, nullable               | the day's allowance (`EmployeeDailyExpense`, §11.3)                                                                   |
| `unitEmployeeRate`                            | decimal, nullable            | overrides the order line's rate                                                                                       |
| `showPriceOnMobile`                           | bool, default **false**      | false: every rate and payout the app receives is `null`                                                               |
| `acceptedAt`, `rejectedAt`, `rejectionReason` | nullable                     | set by accept / reject                                                                                                |
| `acceptedQuantity`                            | int, default 0               | the submitted pieces (Σ items), **overwritten by review** (Gap 26)                                                    |
| `items`                                       | `OrderDailyAssignmentItem[]` | pieces per service: `serviceId`, `orderLineId`, `garmentDescription`, `acceptedQuantity`, `unitEmployeeRate`, `notes` |
| `customerSignatureUrl`                        | text, nullable               | the submitted photo: S3 URL, or a `data:` URI in seed data                                                            |
| `workerNotes`                                 | text, nullable               | the worker's note (also receives the assigner's note at creation)                                                     |
| `submittedAt`                                 | datetime, nullable           | set by submit-work                                                                                                    |
| `reviewNotes`, `reviewedById`, `reviewedAt`   | nullable                     | set by the supervisor review                                                                                          |
| `status`                                      | `TaskAssignmentStatus`       | see below                                                                                                             |
| `assignedById`                                | uuid, nullable               |                                                                                                                       |
| `createdAt`, `updatedAt`                      | datetime                     |                                                                                                                       |

`enum TaskAssignmentStatus { ASSIGNED, ACCEPTED, REJECTED, IN_PROGRESS, SUBMITTED, REVIEWED, CANCELLED }` — the exact values the app must use. **`targetQuantity` and `completedQuantity` no longer exist** (removed in `38cf43c`, Gap 27).

### 5.2 Transitions as implemented

The brief expected assigned → accepted → submitted → approved/rejected with resubmission. The backend differs, and the app follows the backend:

| From               | To                         | Actor                 | Endpoint                                               | Guard in code                                                                                                                                                                                    |
| ------------------ | -------------------------- | --------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| (none)             | `ASSIGNED`                 | admin / supervisor    | `POST /orders/:id/daily-assignments` (not for the app) | upsert; re-assigning the same day only updates target and notes                                                                                                                                  |
| `ASSIGNED`         | `ACCEPTED`                 | the assigned employee | `PATCH …/accept`                                       | `ACCEPTED`/`IN_PROGRESS` → returns the row unchanged (200); any other status → `400`                                                                                                             |
| `ASSIGNED`         | `REJECTED`                 | the assigned employee | `PATCH …/reject` (`{ reason? }`)                       | `REJECTED` → unchanged (200); any other status → `400`. The app does not offer it (decision 2026-10-30: Accept and photo Submit only)                                                            |
| any but `REVIEWED` | `SUBMITTED`                | the assigned employee | `POST …/submit-work`                                   | ownership; not before the assignment date (Asia/Colombo); a photo URL must exist (sent or uploaded earlier); ORDER: Σ pieces > 0, `REVIEWED` refused. SAMPLE tasks have no status guard (Gap 28) |
| any but `REVIEWED` | `REVIEWED`                 | supervisor / admin    | `PATCH …/review`                                       | `itemResults[]` (per item `acceptedQuantity`, optional rate) or a scalar `acceptedQuantity`; overwrites the submitted counts; `400` once reviewed (final)                                        |
| —                  | `IN_PROGRESS`, `CANCELLED` | —                     | —                                                      | **never set by any code path on this branch**; handle them in the UI anyway                                                                                                                      |

There is **no supervisor approve / reject state**: `REJECTED` is the employee declining a task. A review sets `acceptedQuantity` (which may be lower than `completedQuantity`) and `reviewNotes`. The app's reading, with the employee designs' wording (E 3.1, E 3.2):

| Status                    | Pill (tone)        | Detail footer                                            | Note under "My progress"                                                                                                                |
| ------------------------- | ------------------ | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `ASSIGNED`                | Assigned (blue)    | **Accept task**                                          | "Accept the task to start. Your supervisor records your daily output."                                                                  |
| `ACCEPTED`, `IN_PROGRESS` | In progress (blue) | **Submit today's work** (camera), from the task's day on | photograph the signed tally sheet and submit your count; before the day: "You can submit this task from …"                              |
| `SUBMITTED`               | Submitted (teal)   | —                                                        | "Submitted. Your supervisor records your daily output." The backend would allow another submit-work; the app does not offer it (Gap 9). |
| `REVIEWED`                | Done (green)       | —                                                        | review card: "N pieces accepted", plus `reviewNotes`. **Final.**                                                                        |
| `REJECTED`                | Declined (grey)    | —                                                        | "You declined this task" with the reason                                                                                                |
| `CANCELLED`               | Cancelled (grey)   | —                                                        | "This task was cancelled."                                                                                                              |

Two derived pills win over the status while the work is open: **Overdue** (red, and the card gets a red border) when `assignmentDate` is before today, and **Rework** (amber) when the order line's service is a rework service (Gap 21). The list's chips are All, Due today (open, due today), Rework (rework-service tasks) and Done (`SUBMITTED` or `REVIEWED`); its subtitle counts open tasks ("4 assigned to you").

"My progress" shows Done (the submitted `acceptedQuantity`) until review, then only Accepted (the reviewed `acceptedQuantity`): a review overwrites the submitted count, so neither "Done" after review nor the designed Rejected tile can be computed (Gap 26). The designed Rework tile has no data either (Gap 21). The card title is the service alone ("Mending"), not "Mending · 120 garments": tasks have no target any more (Gap 27).

Task detail rows added for `38cf43c`: **Type** "Sample job" (SAMPLE), **Production no.** (`prdNumber`), **Allowance** ("LKR 1,500 · Given/Pending/Cancelled" from `dailyExpense`), and a **Work recorded** card (or **Sample lines**) listing pieces per service from `items` / `lines`, with the amount when prices are shown.

### 5.3 Task list

**`GET /api/v1/orders/my-tasks`** · Bearer · all roles · query `date?: YYYY-MM-DD`

Returns **all** ORDER assignments and SAMPLE jobs of the authenticated user (any status, any date), merged and sorted by `assignmentDate desc`; `date` narrows to one day. No pagination, no status filter (Gaps 4 and 5).

Response `data` (backend `findEmployeeTasks`, `38cf43c`):

```jsonc
{
  "date": "2026-12-07", // echo of the query, or today's UTC date
  "totalTasks": 2,
  "tasks": [
    {
      "assignmentId": "33333333-…", // → Task.id
      "prdNumber": "PRD-20261207-001", // nullable
      "taskType": "ORDER",
      "orderId": "11111111-…",
      "orderNumber": "ORD-2026-0142",
      "customerName": "Lanka Apparel Ltd", // nullable
      "location": "Biyagama factory", // customer site branch, or "Internal workshop"
      "showPriceOnMobile": false, // false (the default) → every rate/payout below is null
      "catalogOptions": [
        // every line of the order: the services the employee can record pieces for
        {
          "orderLineId": "22222222-…",
          "serviceId": "44444444-…",
          "serviceName": "Mending",
          "serviceCode": "MEND",
          "garmentDescription": "Denim jacket",
          "unitRate": null,
        },
      ],
      "items": [
        // pieces recorded per service: [] until submitted, then what was submitted, then what review set
        {
          "id": "…",
          "orderLineId": "22222222-…",
          "serviceId": "44444444-…",
          "serviceName": "Mending",
          "serviceCode": "MEND",
          "garmentDescription": "Denim jacket",
          "acceptedQuantity": 120,
          "unitEmployeeRate": null,
          "earnedAmount": null,
          "notes": null,
        },
      ],
      "dailyExpense": {
        "id": "…",
        "expenseNumber": "EXP-20261207-001",
        "expenseDate": "2026-12-07T00:00:00.000Z",
        "amount": 1500,
        "currency": "LKR",
        "status": "GIVEN",
        "givenAt": "…",
        "isOverdue": false,
      }, // nullable
      "orderLine": {
        // the assignment's line, or the first item, or placeholders ("Multi-Catalog Order Task", "Multiple Catalog Services")
        "orderLineId": "22222222-…",
        "lineNumber": 1,
        "garmentDescription": "Denim jacket",
        "serviceName": "Mending", // joined item service names on a multi-catalog task
        "serviceCode": "MEND",
        "color": "Indigo",
        "size": "M, L, XL",
        "styleNumber": null,
        "unitRate": null,
      },
      "unitRate": null, // LKR per piece, or null when hidden
      "acceptedPayout": null, // Σ items' earnedAmount (or acceptedQuantity × rate), null when hidden
      "assignmentDate": "2026-12-07T00:00:00.000Z", // calendar date, see §2.4
      "acceptedAt": "2026-12-07T03:00:00.000Z",
      "acceptedQuantity": 120, // Σ items; the submitted count, then the reviewed one
      "customerSignatureUrl": "https://…", // https URL, local /uploads URL, or data: URI in seed data
      "status": "SUBMITTED",
      "notes": null, // workerNotes (note the different key)
      "reviewNotes": null,
      "submittedAt": "…",
      "reviewedAt": null,
      "rejectedAt": null,
      "rejectionReason": null,
    },
    {
      "assignmentId": "…", // the QuotationSampleJob id
      "taskType": "SAMPLE",
      "sampleNumber": "SMP-…", // nullable
      "orderId": "…", // the quotation id
      "orderNumber": "SMP-…", // or "QT-… (Sample)"
      "quotationId": "…",
      "quotationNumber": "QT-…",
      "customerName": "…",
      "location": "Sample Stage",
      "showPriceOnMobile": false,
      "orderLine": { "…": "first quotation line" },
      "lines": [
        { "id": "…", "quotationLineId": "…", "serviceName": "Mending", "acceptedQuantity": 0 },
      ],
      "unitRate": null, // the job's flat rate (jobSalary) when shown
      "acceptedPayout": null, // the flat rate once any piece is accepted
      "…": "same status/date/note fields as ORDER; no catalogOptions, items, dailyExpense or prdNumber",
    },
  ],
}
```

**Removed in `38cf43c`:** `targetQuantity`, `completedQuantity`, `estimatedPayout`, `completedPayout`. The app's schema had required the first two, so against `38cf43c` the old build dropped every task; the current schema matches the shape above and treats every new field as optional, so a backend without them still parses. All money values are plain JSON numbers.

A near-duplicate **`GET /api/v1/employee/tasks`** (role EMPLOYEE only) returns the same list with the extra top-level `employeeId`, `userId`, `name`, `role`, the note under the key `workerNotes`, and **without** `acceptedAt`, `rejectedAt` and `rejectionReason`. The app uses `/orders/my-tasks` because it carries `acceptedAt`, works for every role, and lives beside the accept / signature / submit endpoints.

Errors: `401`; `500` for an unparseable `date`.

### 5.4 Accept

**`PATCH /api/v1/orders/daily-assignments/:assignmentId/accept`** · Bearer · all roles · no body

Sets `status = ACCEPTED` and `acceptedAt = now()`. Idempotent for `ACCEPTED` / `IN_PROGRESS` (returns the current row, 200).

Response `data` is the full assignment (the shape returned by accept, submit-work and review, called `DailyAssignmentDto` in the app):

```jsonc
{
  "id": "33333333-…",
  "orderId": "11111111-…",
  "orderLineId": "22222222-…",
  "employeeId": "e0f76534-…",
  "assignmentDate": "2026-10-20T00:00:00.000Z",
  "acceptedQuantity": 0,
  "taskType": "ORDER", // since 38cf43c; a SAMPLE job maps to the same shape
  "customerSignatureUrl": null,
  "workerNotes": null,
  "submittedAt": null,
  "reviewNotes": null,
  "reviewedById": null,
  "reviewedAt": null,
  "status": "ACCEPTED",
  "assignedById": "d9e65423-…", // nullable
  "createdAt": "2026-10-20T08:00:00.000Z",
  "updatedAt": "2026-10-20T09:12:00.000Z",
  "employee": {
    "id": "…",
    "userId": "user00002",
    "name": "…",
    "phone": "…",
    "imageUrl": null,
    "isActive": true,
  }, // nullable
  "orderLine": {
    "id": "22222222-…",
    "lineNumber": 1,
    "garmentDescription": "Men's Formal Shirts",
    "serviceName": "Mending & Stitch Repair",
    "serviceCode": "MEND",
  }, // nullable; no color/size/style/customer here
  "reviewedBy": null, // { id, name, userName } | null  (userName actually carries the reviewer's userId)
  "acceptedAt": "2026-10-20T09:12:00.000Z",
}
```

Because this shape lacks `customerName`, `location`, `color`, `size`, `styleNumber` and `orderNumber`, the app merges it into the cached list item rather than replacing it.

Errors: `400 Validation failed (uuid v 4 is expected)`; `400 Cannot accept task with status X`; `401`; `403 You are not authorized to accept this assignment`; `404 Daily assignment "…" not found`.

### 5.5 Task detail

There is no single-assignment read endpoint for employees (`GET /orders/:id/daily-assignments` is admin/supervisor only; Gap 11). The detail screen reads the task from the cached list and the list is refetched after every mutation.

### 5.6 Order progress (optional)

**`GET /api/v1/orders/:id/progress`** · Bearer · all roles. Returns order-level totals (`summary: { received, completed, accepted, remaining, acceptedPercentage }`, per-line `services[]`, `expectedDeliveryDate`). Not needed for v1; available if the detail screen should show the order's delivery date later.

---

## 6. Submission

Submitting a task is **two requests**: upload the photo, then post the quantities with the returned URL. Both are keyed by the assignment id, so retries never create duplicate records (see Gap 8 for the trade-offs).

### 6.1 Step 1: upload the photo

**`POST /api/v1/orders/daily-assignments/:assignmentId/signature`** · Bearer · all roles · `multipart/form-data`

| Part   | Required | Rules                                                                                                                                           |
| ------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `file` | yes      | one image; MIME type must be one of `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/svg+xml`; **max 5 MB** (5 × 1024 × 1024 bytes) |

The app sends a compressed JPEG (`type: 'image/jpeg'`, filename ending in `.jpg`); the MIME type is taken from the multipart part, so the filename extension only decides the S3 key suffix. No other form fields are accepted. Ownership: an EMPLOYEE may upload only for their own assignment (`403`); SUPERVISOR / ADMIN may upload for anyone.

Server behaviour: deletes the previous signature object if one exists, then stores the file at `s3://<bucket>/<employeeId>/<orderId>/<timestamp>-<uuid>.jpg` and returns a public URL (`https://<bucket>.s3.<region>.amazonaws.com/<key>` or `<AWS_S3_CUSTOM_DOMAIN>/<key>`). Since `38cf43c` it also **saves the URL on the assignment (or sample job) at once**, and refuses a task whose day has not come (`400 Cannot upload signature proof for future assignment date …`).

With `STORAGE_DRIVER=local` the file is written to disk and served by the API under `/uploads/…`; the URL is built from `LOCAL_STORAGE_BASE_URL`, then `APP_URL`, then **`http://localhost:3000`**, which a phone cannot reach (Gap 33). The app's mappers pass every photo URL (task photos and the profile picture) through `resolveMediaUrl`, which moves a relative `/uploads/…` path, or an `/uploads/…` URL on a loopback host, to the API's own origin.

Response `201`:

```jsonc
{
  "success": true,
  "statusCode": 201,
  "message": "Signature uploaded successfully to S3",
  "data": { "url": "https://…/e0f7…/1111…/1760950000000-9b1c….jpg" },
  "timestamp": "…",
}
```

Errors: `400 File is required in "file" form field`; `400 Invalid file type '…'. Allowed types: …`; `400 File size exceeds limit of 5.0 MB`; `401`; `403`; `404`; `500 AWS S3 is not configured on this server…`; `500 S3 upload failed: …`.

### 6.2 Step 2: submit the work

**`POST /api/v1/orders/daily-assignments/:assignmentId/submit-work`** · Bearer · all roles · JSON

Body (`SubmitDailyWorkDto`, `38cf43c`):

| Field                  | Type    | Required | Rules                                                                                                                                                       |
| ---------------------- | ------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items`                | array   | no       | ≥ 1 entry when present; each `{ serviceId (UUID v4, required), orderLineId? (UUID v4), garmentDescription?, acceptedQuantity (int ≥ 0, required), notes? }` |
| `acceptedQuantity`     | integer | no       | `≥ 0`; used when `items` is absent (ORDER: recorded against the assignment's line or the order's first line; SAMPLE: the only count, see below)             |
| `customerSignatureUrl` | string  | no       | the URL from step 1. A `data:image/…;base64,…` string is also accepted and uploaded server-side, but the app never sends base64                             |
| `workerNotes`          | string  | no       | **no length limit server-side** (Postgres `text`); when omitted the existing note is kept                                                                   |

**`completedQuantity` was removed**: sending it now fails with `400 property completedQuantity should not exist`, which is what the pre-`38cf43c` app did on every submission.

Effect on an ORDER task: each item is matched to an order line (by `orderLineId`, else by `serviceId`); a service with no line on the order gets a **new order line created on the customer's order**, rated from the rate card. The task's items are deleted and recreated, `acceptedQuantity = Σ items`, `submittedAt = now()`, `status = SUBMITTED`. Σ must be > 0; a `REVIEWED` task is refused.

Effect on a SAMPLE job: `items` is **ignored**; the scalar `acceptedQuantity` is spread over the job's lines (each up to its target, the rest on the last line). On this route a photo is still required, although the service means to exempt samples (Gap 28); the app always sends one, so it works.

Response `201`; `data` is the `DailyAssignmentDto` of §5.4 with `status: "SUBMITTED"`.

Errors: `400` validation array; `400 Total accepted quantity … must be greater than 0.`; `400 Cannot submit work for future assignment date …`; `400 Customer signature proof image is required …`; `400 This assignment has already been reviewed …`; `400 Order line "…" does not belong to order "…"`; `400 You are not authorized to submit work for this assignment`; `401`; `404 Daily assignment "…" not found` / `Catalog service with ID "…" not found`.

**What the app sends** (`toSubmitWorkRequest`): an ORDER task with catalog options sends `items` — one entry per order line with pieces, `{ serviceId, orderLineId, acceptedQuantity }`, lines left at 0 omitted. A SAMPLE job, or an ORDER task without catalog options, sends the single `acceptedQuantity`. Plus `customerSignatureUrl` and `workerNotes` (only when written). The app does not offer services outside the order (`GET /api/v1/services`, Gap 35).

A second route, `POST /api/v1/employee/assignments/:id/submit-work` (EMPLOYEE only), runs the same ORDER logic; for a SAMPLE job it skips the photo, the future-date and the status checks. The app uses the `/orders` route.

### 6.3 Review (supervisor side, read-only for the app)

**`PATCH /api/v1/orders/daily-assignments/:assignmentId/review`** · SUPERADMIN / ADMIN / SUPERVISOR · body `{ itemResults?: [{ assignmentItemId, acceptedQuantity, unitEmployeeRate?, notes? }], acceptedQuantity?, customerSignatureUrl?, reviewNotes? }`. Overwrites the items' (and the task's) `acceptedQuantity`, sets `status = REVIEWED`, `reviewedAt`, `reviewedById`. The app only ever reads the result (`reviewNotes`, `acceptedQuantity`, `items`, `reviewedAt`).

### 6.4 How the app sends a submission (upload queue)

No screen calls §6.1 or §6.2 directly. The submit screen saves the submission on the device, and the upload queue (`src/features/submission/services/uploadQueue.ts`) sends it:

1. A `clientSubmissionId` (UUID v4, `expo-crypto`) names the queue item and its photo file. It is **not** sent: the backend rejects unknown properties (Gap 8).
2. The compressed photo (JPEG, longest side 1280 px, quality 0.7, always ≤ 5 MB) is copied into the app's document directory, and the item is persisted in MMKV, before any request is made.
3. Step 1 (§6.1) uploads the photo as `multipart/form-data`, field `file`, `image/jpeg`, file name `tally-sheet.jpg`. The returned URL is stored on the item at once, so a later attempt skips straight to step 2 (Gap 7).
4. Step 2 (§6.2) sends `items` (or the single `acceptedQuantity`) and `customerSignatureUrl`, plus `workerNotes` only when the worker wrote one, since an omitted field keeps its stored value.
5. On success the photo file is deleted, the cached task is shown as `SUBMITTED` from the confirmed values, and the task list is refetched. Until then the task shows as "Submitting".

| Failure                                                     | What the queue does                                                                                            |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Network error or timeout while online, `5xx`, `408`, `429`  | Retries after 5 s, 10 s, 20 s… (doubling, at most 10 minutes); after 8 attempts the item waits as "failed"     |
| `400`, `403`, `404`, or a `2xx` body that breaks the schema | Fails at once (retrying cannot help) and shows the reason: the backend's own message for a single-string `400` |
| `401`                                                       | The session ends (Gap 1); the item waits, uncounted, until the same user signs in again                        |
| Connection lost mid-request, or the request cancelled       | Waits for the network, uncounted                                                                               |

The queue store is persisted at version 2 (`items` + `quantity`). A version-1 item saved by the earlier build (with `completedQuantity` / `acceptedQuantity`) is migrated to a single count (`acceptedQuantity ?? completedQuantity`), and one that had failed with a validation error (the `completedQuantity` rejection) is queued again.

Order: one upload at a time, oldest first, only for the signed-in user. A task's submission also waits while that task's accept is still pending on the device: submit-work has no status check (§5.2), so a submission that lands first would make the late accept fail with `400`.

The queue runs when the app starts (after the cached data is restored), when the device comes online, when the app returns to the foreground, when a user signs in, when a pending accept finishes, and when a backoff wait ends while the app is open. "Sync now" in the sync center retries every failed item that retrying can help.

---

## 7. Validation rules the app mirrors

| Where                        | Rule                                                                                                                         | Source                                      |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Login: identifier            | required, non-empty after trimming; the app also strips inner spaces                                                         | `MobileLoginDto.phone`                      |
| Login: password              | required, min 6 characters                                                                                                   | `MobileLoginDto.password`                   |
| Submit: pieces               | one field per catalog line (one field for a sample job), each integer ≥ 0 (empty = 0); Σ > 0; **app-only:** at most 5 digits | `SubmitDailyWorkDto`, `submitDailyWork`     |
| Submit: day                  | not before the task's day (the app hides Submit until then)                                                                  | `submitDailyWork`, `uploadSignature`        |
| First-time / change password | new password ≥ 8 characters, typed twice; ≠ the current one (change)                                                         | `FirstTimePasswordDto`, `ChangePasswordDto` |
| Submit: note                 | optional; **app-only:** max 500 characters (the server has no limit; see Gap 13)                                             | —                                           |
| Submit: photo                | JPEG, ≤ 5 MB after compression; the app targets ~1280 px longest side at quality 0.7, which lands well under 1 MB            | `S3Service` defaults                        |
| Route ids                    | UUID v4                                                                                                                      | `ParseUUIDPipe({ version: '4' })`           |
| `date` query                 | `YYYY-MM-DD`, local calendar date                                                                                            | §2.4                                        |

Mapping `400` validation arrays to form fields: messages carry no field key, but every constraint message on the DTOs the app uses starts with a recognisable prefix. The data layer keeps a per-endpoint prefix table: `Mobile number` → `phone`, `Password` → `password`; for change password `Current password` → `currentPassword`, `New password` → `newPassword`; for first-time password `New password` → `newPassword`. Submit-work errors are shown on the queued item, not on a form (the form has already been sent). Unmatched messages are shown as a form-level error. A per-request `credentialErrorMap` does the same for `401`/`403` messages that mean a typed password is wrong (Gap 31), so they never end the session.

---

## 8. Backend DTO → app `Task` model

As implemented in `src/features/tasks/data/taskMapper.ts`:

| App field                                                | Source                                                                                                                                                                    |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                                                     | `assignmentId` (list) / `id` (mutation responses)                                                                                                                         |
| `type`                                                   | `taskType` (`ORDER` when absent)                                                                                                                                          |
| `title`                                                  | the service, else the garment description, else "Task" (no target any more, Gap 27)                                                                                       |
| `garment`                                                | `{ description: garmentDescription, color, size, styleNumber }` for the detail rows Style ("Denim jacket · Indigo"), Style no. and Sizes                                  |
| `payout`                                                 | `{ unitRate, accepted: acceptedPayout }`, both `null` when `showPriceOnMobile` is false                                                                                   |
| `productionNumber`                                       | `prdNumber`                                                                                                                                                               |
| `workLines`                                              | `catalogOptions` → `{ orderLineId, serviceId, serviceName, garmentDescription, unitRate }`; empty for SAMPLE                                                              |
| `workItems`                                              | `items` → `{ id, serviceName, garmentDescription, quantity: acceptedQuantity, amount: earnedAmount }`; for SAMPLE, `lines` (amount null)                                  |
| `allowance`                                              | `dailyExpense` → `{ amount, currency, status, givenAt }`                                                                                                                  |
| `rejectionReason`                                        | `rejectionReason` (the employee's reason for declining)                                                                                                                   |
| `serviceName`, `orderNumber`, `customerName`, `location` | the same-named fields, kept for the card and the detail screen                                                                                                            |
| `status`                                                 | `status` (exact enum value)                                                                                                                                               |
| `dueDate`                                                | `assignmentDate` as a calendar date (`YYYY-MM-DD`); overdue = an open status (ASSIGNED, ACCEPTED, IN_PROGRESS) and a date before today (local), shown as "Overdue N days" |
| `acceptedAt`                                             | `acceptedAt`                                                                                                                                                              |
| `instructions`                                           | `notes` while `submittedAt` is null: before submission the column holds the assigner's note (Gap 18)                                                                      |
| `latestSubmission`                                       | null until `submittedAt` is set; then `{ photoUrl: resolveMediaUrl(customerSignatureUrl), note: notes, submittedAt, quantity: acceptedQuantity }`                         |
| `review`                                                 | once REVIEWED (or `reviewedAt` is set): `{ reviewedAt, notes: reviewNotes, acceptedQuantity }`                                                                            |

The list is validated item by item: a row that breaks the schema is dropped and reported to Sentry, and the rest of the list still shows.

`customerSignatureUrl` may be an `https://` URL, a local-storage `/uploads/…` URL (§6.1), or, in seed data, a `data:image/svg+xml;utf8,…` string; `expo-image` renders all of them once `resolveMediaUrl` has fixed the local-storage host.

The persisted query cache is versioned (`CACHE_SCHEMA_VERSION` 3 since the `38cf43c` update), so a cache holding the old `Task` shape is discarded on the first start of the new build. Paused offline accepts are discarded with it; the task then shows Assigned again and can be accepted again.

---

## 9. Gaps

Each gap lists what the app needs, what the branch has, a minimal backend change for the backend developer, and the mobile-side workaround used until then. Nothing in `backend/` was changed.

**Closed on `dev` (§16):** 1 (refresh token), 2 (logout), 14 (`code: ACCOUNT_INACTIVE`, already a `403` since 83d287c), 20 (teams and supervisors via `GET /employee/groups`), 23 and 34 (bank details on the profile replace a payout-account endpoint). The rows below keep their history.

| #   | Topic                                           | Backend today                                                                                                                                                                                                                                                                                                                                                     | Proposed minimal backend change                                                                                                                                                                                                                                                                                                                        | Mobile workaround now                                                                                                                                                                                                                                                                                |
| --- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Token refresh**                               | Single 7-day access JWT; no refresh token or endpoint.                                                                                                                                                                                                                                                                                                            | Issue a long-lived refresh token at login, add `POST /api/v1/auth/refresh` (`{ refreshToken }` → new pair) and store a per-user refresh-token version so logout/deactivation can revoke it. Shorten the access token to ~1 hour once refresh exists.                                                                                                   | Keep the 7-day token in SecureStore; on any `401` outside login, clear the session and route to login. The app does not log out by the device clock: field phones often have a wrong clock, and waiting for the server's `401` keeps cached tasks visible and queued submissions safe while offline. |
| 2   | **Logout**                                      | No endpoint; nothing to revoke.                                                                                                                                                                                                                                                                                                                                   | `POST /api/v1/auth/logout` that invalidates the refresh token (with Gap 1).                                                                                                                                                                                                                                                                            | Client-side only: delete tokens, clear MMKV, query cache and stores.                                                                                                                                                                                                                                 |
| 3   | **Current-user endpoint**                       | Role-specific `GET /employee/profile`, `/supervisor/profile`, `/admin/profile`, `/superadmin/profile`, each guarded to its own role.                                                                                                                                                                                                                              | Add `GET /api/v1/auth/me` returning the sanitized user for whichever role the token carries.                                                                                                                                                                                                                                                           | Read `role` from the token and choose the path accordingly. Until the profile loads, or when it fails, the profile shows the employee ID and phone from the token; admin accounts show only those.                                                                                                   |
| 4   | **Task list pagination**                        | `GET /orders/my-tasks` returns every assignment of the user, unbounded; only `date` filters. (`GET /orders` has `page`/`limit`, my-tasks does not.)                                                                                                                                                                                                               | Add `page`, `limit` (default 20) and a `from`/`to` date range to my-tasks, returning `{ items, meta: { page, limit, total, totalPages } }` like `GET /orders`.                                                                                                                                                                                         | One query, cached and persisted; the FlashList renders the full array. Infinite-query plumbing is written against the proposed `meta` shape but currently receives a single page. Volume is small (one row per employee per line per day).                                                           |
| 5   | **Status filter**                               | None on my-tasks (exists only on the supervisor's `GET /orders/:id/daily-assignments?status=`).                                                                                                                                                                                                                                                                   | Accept `status` (single value or comma list) on my-tasks.                                                                                                                                                                                                                                                                                              | Filter chips are applied client-side over the cached list.                                                                                                                                                                                                                                           |
| 6   | **Accept endpoint**                             | ✔ Exists and is idempotent.                                                                                                                                                                                                                                                                                                                                       | Return `409` instead of `400` for a status conflict so the app can distinguish it from validation errors.                                                                                                                                                                                                                                              | Treat `400 Cannot accept task with status …` as a conflict: refetch the task and show its real status.                                                                                                                                                                                               |
| 7   | **Photo submission**                            | Two calls (multipart upload, then JSON submit). Limits: 5 MB, image MIME types. S3 must be configured even in development.                                                                                                                                                                                                                                        | Accept the photo on `submit-work` itself as `multipart/form-data` (`file` + the four fields) so a submission is one atomic request; optionally add a local-disk storage driver for development.                                                                                                                                                        | The upload-queue job has two persisted steps: `upload` (stores the returned URL on the queue item) then `submit`. A retry after a successful step 1 skips straight to step 2, so a crash between the calls never re-uploads.                                                                         |
| 8   | **Idempotency key (`clientSubmissionId`)**      | None. Submit-work is an overwrite keyed by assignment id, so a retried submit cannot create a duplicate row, but a retried step 1 creates (and then replaces) another S3 object.                                                                                                                                                                                  | Accept an optional `clientSubmissionId` (uuid) on submit-work and the signature upload, store it on the assignment, and return the stored result unchanged when the same id is sent again.                                                                                                                                                             | The app generates `clientSubmissionId` per queue item today and keeps it in the queue record so it can be sent as soon as the field exists; until then it is used only locally, as the queue item's id and the photo's file name (§6.4).                                                             |
| 9   | **Supervisor rejection / resubmission**         | `REJECTED` means the **employee** declined (`PATCH …/reject`). A review produces `REVIEWED` with overwritten counts and free-text `reviewNotes`; review refuses an already-reviewed row. Since `38cf43c` submit-work refuses a `REVIEWED` ORDER task but still accepts `ASSIGNED`, `REJECTED`, `CANCELLED` and `SUBMITTED` ones (and any status of a SAMPLE job). | Add a supervisor "send back" outcome (or a separate `REWORK` state, see Gap 21) and guard submit-work to `ACCEPTED`/`IN_PROGRESS` (and the send-back state).                                                                                                                                                                                           | `REVIEWED` is final. The detail screen shows the review card (accepted of reported pieces, `reviewNotes`). The app does not offer a second submit while `SUBMITTED`, and does not offer Decline.                                                                                                     |
| 10  | **Target unit and due date fields**             | (`targetQuantity` itself was removed in `38cf43c`, Gap 27.) The unit (`orderLine.trackingUnit`, e.g. `Bundle (1 bundle = 12 garments)`) and the order's `expectedDeliveryDate` are **not** in the my-tasks payload.                                                                                                                                               | Add `orderLine.trackingUnit` and `order.expectedDeliveryDate` to the my-tasks task object.                                                                                                                                                                                                                                                             | Unit shown as "garments" (the designs' word); due date = `assignmentDate`.                                                                                                                                                                                                                           |
| 11  | **Single-task detail endpoint**                 | None for employees.                                                                                                                                                                                                                                                                                                                                               | `GET /api/v1/orders/daily-assignments/:assignmentId` for the assignment's own employee (same `DailyAssignmentDto`), including customer/location/order fields.                                                                                                                                                                                          | Detail reads from the cached list; mutation responses are merged into the cached item; list refetched after each mutation.                                                                                                                                                                           |
| 12  | **Validation error field mapping**              | `400` bodies carry `message: string[]` with no field names.                                                                                                                                                                                                                                                                                                       | Return `errors: { field: string[] }` alongside `message` (a custom `exceptionFactory` on the `ValidationPipe`).                                                                                                                                                                                                                                        | Prefix table per endpoint (§7); unmatched messages become a form-level error.                                                                                                                                                                                                                        |
| 13  | **Note length**                                 | `workerNotes` is unlimited `text`.                                                                                                                                                                                                                                                                                                                                | `@MaxLength(500)` on `workerNotes` (and `reviewNotes`).                                                                                                                                                                                                                                                                                                | App-side zod limit of 500 characters; documented as app-only.                                                                                                                                                                                                                                        |
| 14  | **Account deactivated mid-session**             | Returns `401 User account is invalid or deactivated` on the next request; indistinguishable by status from an expired token.                                                                                                                                                                                                                                      | Use a distinct code (`403` with `error: "AccountInactive"`) for deactivated accounts.                                                                                                                                                                                                                                                                  | Any non-login `401` logs the user out; the login screen then shows the backend's inactive-account message on their next attempt.                                                                                                                                                                     |
| 15  | **`IN_PROGRESS` / `CANCELLED`**                 | Defined in the enum but never set by any code path on this branch.                                                                                                                                                                                                                                                                                                | Either set `IN_PROGRESS` on accept (and drop `ACCEPTED`), or remove the unused values; add a cancel endpoint if cancellation is a real flow.                                                                                                                                                                                                           | The app handles both defensively: `IN_PROGRESS` behaves like `ACCEPTED`, `CANCELLED` is read-only.                                                                                                                                                                                                   |
| 16  | **API documentation**                           | `API_DOCUMENTATION.md` and both CSV catalogs predate the mobile endpoints and show a placeholder task shape.                                                                                                                                                                                                                                                      | Add `@nestjs/swagger` and decorate the DTOs, or regenerate the catalog, so this contract can be diffed against a spec. (No type generator is added on the mobile side without approval.)                                                                                                                                                               | This document is the contract; it names the commit it was read from.                                                                                                                                                                                                                                 |
| 17  | **Transport security**                          | HTTP only; TLS is expected to be terminated by the deployment (Nginx on port 80 in the CI workflow).                                                                                                                                                                                                                                                              | Serve the API over HTTPS in preview and production.                                                                                                                                                                                                                                                                                                    | Development builds allow cleartext to local hosts; preview/production builds require an `https://` `EXPO_PUBLIC_API_URL`.                                                                                                                                                                            |
| 18  | **Assigner and worker notes share one column**  | `workerNotes` receives the assigner's note when the assignment is created and the worker's note on submit-work, which overwrites it (or keeps it when the worker sends none).                                                                                                                                                                                     | Store the assigner's note in its own column (for example `assignmentNotes`) and return it as a separate field in my-tasks.                                                                                                                                                                                                                             | Before submission the app shows `notes` as Instructions; after submission as the worker's note. A submission without a note may therefore show the assigner's text as the worker's.                                                                                                                  |
| 19  | **Forgot password (E 1.4–1.6)**                 | No password reset, OTP or SMS anywhere in the backend.                                                                                                                                                                                                                                                                                                            | `POST /auth/mobile/password-reset/request` (`{ phone }` → `{ resendAfterSeconds, expiresInSeconds }`, sends a 6-digit SMS code, rate limited), `…/verify` (`{ phone, code }` → `{ resetToken }`, short-lived, single use), `…/complete` (`{ resetToken, newPassword }`). Answer `request` the same way for unknown numbers to avoid account discovery. | Built against a mock (code `123456`) behind `features.passwordReset`, which is on only in mock mode, so the "Forgot password?" link does not show against the real backend. Proposed shapes in §12.                                                                                                  |
| 20  | **Team and supervisor on the profile (E 6.1)**  | Groups and their supervisors exist, but `GET /employee/profile` returns neither and the groups endpoints are ADMIN-only.                                                                                                                                                                                                                                          | Add `groups: [{ id, name, supervisor: { id, name } }]` to the employee profile payload.                                                                                                                                                                                                                                                                | The Team and Supervisor rows are left out of Profile, and the Supervisor row out of the task detail.                                                                                                                                                                                                 |
| 21  | **Rework (E 3.1, E 3.2)**                       | No rework status or quantity. Rework only exists as a service in the catalogue (the seed's `Rework` service).                                                                                                                                                                                                                                                     | If rework is a review outcome, store `reworkQuantity` (and rejected) on the assignment at review time and expose them in my-tasks.                                                                                                                                                                                                                     | A task whose service name contains "rework" shows the Rework pill while open, and the Rework chip filters those tasks. The progress tiles show Done, Accepted and Rejected (= reported − accepted after review); the designed Rework tile is left out.                                               |
| 22  | **Withdrawal requests (E 5.1–5.5)**             | Payouts are recorded by an admin after the fact (`POST /admin/employees/:id/payments`, `EmployeeSalaryPayment`). An employee cannot request one, and there is no pending/rejected state.                                                                                                                                                                          | `POST /employee/withdrawals` (`{ amount, payoutAccountId }`, `amount ≤ remainingBalance − pending`) and `GET /employee/withdrawals` with `PENDING / PAID / REJECTED`, a reference such as `WD-2026-0031`, and the account; the admin's payment approves a request. Hold pending amounts in `remainingBalance`.                                         | The request, review and sent screens run against a mock behind `features.withdrawalRequests` (mock mode only). Against the real backend the Withdraw tab shows the payout history built from the salary's recorded payments (all "Paid"), and Home's button reads "View payouts".                    |
| 23  | **Payout account (E 5.1, E 6.1)**               | No bank account on the user.                                                                                                                                                                                                                                                                                                                                      | `GET /employee/payout-account` → `{ id, bankName, bankCode, branchName, accountHolderName, accountNumberLast4, verified }`, maintained by admins.                                                                                                                                                                                                      | Mock only, behind `features.payoutAccount`; the Profile row and the "Payout to" card are hidden against the real backend.                                                                                                                                                                            |
| 24  | **Pending earnings and periods (E 4.1, E 4.2)** | `GET /employee/salary` lists `REVIEWED` work only; `38cf43c` added `?month=YYYY-MM` (rows and payments only; the summary stays all-time). Nothing reports work waiting for review.                                                                                                                                                                                | Add `from`/`to` to the salary endpoint and a `pendingAssignments` list (submitted, not reviewed) with the submitted pieces × rate.                                                                                                                                                                                                                     | Pending rows and the estimate come from my-tasks (`SUBMITTED`, `acceptedPayout`); the period is filtered on the phone (§11.2); `?month` is not used.                                                                                                                                                 |
| 25  | **Task detail extras (E 3.2)**                  | No defect description, no reference photos, no supervisor on the assignment.                                                                                                                                                                                                                                                                                      | Add `defectDescription` and `referencePhotoUrls[]` to the order line (or assignment) and the assigner's name to my-tasks.                                                                                                                                                                                                                              | The Defect and Supervisor rows are left out; the photo tiles show the submitted tally-sheet photo only.                                                                                                                                                                                              |
| 26  | **Submitted vs approved pieces**                | One `acceptedQuantity` per item/task: submit-work writes the employee's count, review **overwrites** it. After review nobody can see what was submitted.                                                                                                                                                                                                          | Keep the employee's count (e.g. `submittedQuantity` on the item and the assignment) and expose both in my-tasks and the salary rows.                                                                                                                                                                                                                   | "My progress" shows Done until review, then only Accepted; the designed Rejected tile is left out; the review card says "N pieces accepted".                                                                                                                                                         |
| 27  | **No target quantity**                          | `targetQuantity` (and `completedQuantity`) were removed from `OrderDailyAssignment`; my-tasks has no target. Sample job lines still have one, but it is not exposed.                                                                                                                                                                                              | If the designs' "Mending · 120 garments" target and progress are still wanted, add a per-task (or per-item) target back and return it in my-tasks.                                                                                                                                                                                                     | Titles show the service only; the submit screen's summary tile shows the order number instead of the target.                                                                                                                                                                                         |
| 28  | **Sample job submission**                       | `OrdersService` exempts SAMPLE from the photo, but the repository still demands one on `/orders/…/submit-work`; `items` is ignored for samples; samples have no `REVIEWED` guard; `/employee/assignments/:id/submit-work` skips photo, date and status checks for samples.                                                                                        | Drop the photo check for SAMPLE in `orders.repository.impl.ts` (submitDailyWork), refuse `REVIEWED` samples, and apply the same date/status rules on both routes. Document that samples take a single `acceptedQuantity`.                                                                                                                              | The app always uploads a photo and sends the single `acceptedQuantity` for SAMPLE tasks, so the `/orders` route works.                                                                                                                                                                               |
| 29  | **`mustChangePassword` not enforced**           | Login returns a full token even when `mustChangePassword` is true; no guard checks it.                                                                                                                                                                                                                                                                            | Reject other routes with `403` (`error: "PasswordChangeRequired"`) while the flag is set, or issue a short-lived token that only `first-time-password` accepts.                                                                                                                                                                                        | The app drops that token and requires **Set your password** (`POST /auth/first-time-password`) before it opens (§3.5).                                                                                                                                                                               |
| 30  | **Profile endpoints fail (500)**                | `EmployeeService.getProfile` and `SupervisorService.getProfile` select `createdBy.adminId`, which no longer exists on `User`; so do three selects in `group-tasks.service.ts` and `employee.service.ts#getAssignedGroups`. Prisma rejects the query.                                                                                                              | Replace `adminId: true` with `userId: true` in those selects.                                                                                                                                                                                                                                                                                          | Profile and Home fall back to the employee ID and phone from the token; the name and photo are missing until fixed.                                                                                                                                                                                  |
| 31  | **Wrong current password is a 401**             | `POST /auth/change-password` answers a wrong current password with `401` (the token-expiry status) and a reused password with `403`.                                                                                                                                                                                                                              | Return `400` (or `422`) with a field-specific message for both.                                                                                                                                                                                                                                                                                        | `credentialErrorMap`: that exact 401/403 message becomes a field error and never ends the session; any other 401 still signs out.                                                                                                                                                                    |
| 32  | **Hidden prices vs totals**                     | With `showPriceOnMobile: false` every rate/amount row is `null`, but `salarySummary.totalEarned` / `remainingBalance` still count that work at its real rate.                                                                                                                                                                                                     | Decide the rule: either hide the totals too (and send a flag), or send per-row amounts. Ideally add per-period totals to the salary response (Gap 24).                                                                                                                                                                                                 | Rows show "—"; period amounts add only visible prices and the Earnings screen says that some rates are hidden; Available/withdrawn keep the backend's all-time figures.                                                                                                                              |
| 33  | **Local upload URLs**                           | `STORAGE_DRIVER=local` builds URLs from `LOCAL_STORAGE_BASE_URL`, else `APP_URL`, else `http://localhost:3000`.                                                                                                                                                                                                                                                   | Set `LOCAL_STORAGE_BASE_URL` to the public API origin wherever local storage is used, or store relative `/uploads/…` paths.                                                                                                                                                                                                                            | `resolveMediaUrl` moves relative and loopback `/uploads/…` URLs to the API origin.                                                                                                                                                                                                                   |
| 34  | **Bank details unused**                         | `User` now has `accNumber`, `accHolder`, `bank`, `branch` (and login returns them), but `GET /employee/profile` does not select them and `PATCH /employee/profile` ignores them.                                                                                                                                                                                  | Return them (masked) from the profile, or serve them as `GET /employee/payout-account` (Gap 23).                                                                                                                                                                                                                                                       | The payout account stays mock-only behind `features.payoutAccount`.                                                                                                                                                                                                                                  |
| 35  | **Extra services on a submission**              | `GET /api/v1/services` is open to EMPLOYEE; submit-work creates a **new order line on the customer's order** for any service without one.                                                                                                                                                                                                                         | Confirm with the business whether employees may add billable services; if yes, add an approval step or flag such lines for admin review.                                                                                                                                                                                                               | Not offered: the submit form lists only the order's `catalogOptions`. Needs a product decision and a design.                                                                                                                                                                                         |

---

## 10. Seed data (for manual testing)

`backend-local/` runs `npm run db:seed` (the backend's seed) and then `npm run db:seed:mobile`, which resets the test employee's data relative to the day it runs (re-run it on the day you test; dates are Asia/Colombo days). All accounts share the main seed's default password from `prisma/seed.ts`, deliberately not repeated here. Type the number with `+94`, `0` or neither.

| Phone                               | Account                                          | What it has                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| +94 77 123 4567                     | Kasun Fernando, `user00006`, EMPLOYEE (28, Male) | 14 tasks for Lanka Apparel Ltd (Biyagama site or "Internal workshop"): today Mending 120 ACCEPTED and Rework 14 ASSIGNED (for Accept); yesterday one ACCEPTED without a photo (for Submit) and one SUBMITTED 184/190; one REJECTED; Coloring 80 overdue by 6 days; Mending 60 in 3 days; 7 REVIEWED in the last 2–9 days with photos in S3Mock. Salary: LKR 25,560 approved, 10,000 paid in three bank transfers, 15,560 balance (the Figma Home figures). |
| +94 71 234 5673                     | Sunethra Bandara, inactive                       | sign-in refused: "Your account is inactive. Please contact your supervisor." (checked before the password)                                                                                                                                                                                                                                                                                                                                                 |
| +94 71 234 5671 / 5672, +1234567890 | Kamal Perera, Nimal Silva, John Doe              | one REVIEWED task each                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| +9876543210                         | Jane Smith, SUPERVISOR                           | the app refuses it (employee-only, §3.4); the employee endpoints answer `403`                                                                                                                                                                                                                                                                                                                                                                              |

Order numbers are `ORD-2026-0151` to `0154` (the backend's own format; the main seed already uses 0138, 0142 and 0143 for other customers). Services: Mending (LKR 18 a piece), Coloring (32), Rework (10).

### 10.1 Behaviour seen on the local run

- `GET /orders/my-tasks` without `date` returns every assignment; its `date` field is today's **UTC** date. An unparsable `date` (for example `30-10-2026`) is a `500`.
- `GET /employee/salary` reports `branchName: null` for workshop orders, where the task lists say "Internal workshop".
- `POST …/submit-work` has no status check: submitting a `REVIEWED` task sets it back to `SUBMITTED` and drops it out of the salary. The app never offers a submit outside `ACCEPTED`/`IN_PROGRESS`.
- A handler that returns `{ message, ...rest }` gets `message` lifted into the envelope and `data = rest` (the signature upload's `data` is `{ url }`; the password change's is `{ user }`).
- The photo URL from S3Mock (`http://localhost:9090/mending-local/<employee>/<order>/<file>.jpg`) downloads with the uploaded bytes; on a USB phone it needs `adb reverse tcp:9090 tcp:9090`.
- The login limit (5 a minute) is read when the auth controller is imported, before `.env` loads, so `backend-local` starts with `npm run start:local` (`--env-file .env`) to raise it.

The app's zod schemas, mappers and domain rules were run over these responses on 2026-10-30: every item parsed, and Home, Earnings and Withdraw computed LKR 15,560 available, 25,560 approved and 10,000 withdrawn. **These samples and `backend-local/` are from `a3d3272`; the `38cf43c` shapes have not been run locally yet** (they were read from the code, and the mocks reproduce them).

---

## 11. Earnings and payouts

### 11.1 Salary

**`GET /api/v1/employee/salary`** · Bearer · role EMPLOYEE · optional `?month=YYYY-MM` (filters `acceptedAssignments` and `payments`; the summaries stay all-time; the app does not send it)

Response `data`:

```jsonc
{
  "employee": {
    "id": "e0f7…",
    "userId": "user00006",
    "name": "Kasun Fernando",
    "role": "EMPLOYEE",
  },
  "salarySummary": {
    "totalEarned": 25552, // Σ of every REVIEWED item and sample job at its real rate, hidden prices included (Gap 32)
    "totalPaid": 10000, // Σ amount of every recorded payment
    "remainingBalance": 15552, // max(0, totalEarned − totalPaid)
    "totalAcceptedGarments": 1054,
    "paymentCount": 2,
    "currency": "LKR",
  },
  "expenseSummary": { "totalGiven": 3000, "pendingCount": 1 }, // daily allowances, all time (§11.3)
  "dailyExpenses": [
    {
      "id": "…",
      "expenseNumber": "EXP-…",
      "expenseDate": "…",
      "amount": 1500,
      "status": "GIVEN",
      "givenAt": "…",
    },
  ],
  "acceptedAssignments": [
    {
      // one row per reviewed item (assignmentId repeats on a multi-catalog task), or per sample job
      "assignmentId": "…",
      "assignmentItemId": "…", // absent on a single-line or sample row
      "taskType": "ORDER", // or SAMPLE
      "orderId": "…",
      "orderNumber": "ORD-2026-0142",
      "customerName": "Lanka Apparel Ltd",
      "branchName": "Biyagama", // nullable
      "garmentDescription": "Denim jacket",
      "serviceName": "Mending",
      "serviceCode": "MEND", // nullable
      "assignmentDate": "2026-10-07T00:00:00.000Z", // calendar date, §2.4
      "acceptedQuantity": 190,
      "showPriceOnMobile": true,
      "unitEmployeeRate": 18, // null when hidden
      "earnedAmount": 3420, // acceptedQuantity × rate (a sample job: its flat rate); null when hidden
      "reviewedAt": "…",
      "workerNotes": null,
      "reviewNotes": "Two pieces sent back for rework.",
      "customerSignatureUrl": "…",
    },
  ],
  "payments": [
    {
      "id": "…",
      "paymentNumber": "SAL-2026-0027",
      "amount": 6000,
      "currency": "LKR",
      "paymentType": "PARTIAL", // PARTIAL | MONTHLY_SETTLEMENT | ADJUSTMENT
      "salaryMonth": "2026-10", // nullable
      "paymentMethod": "BANK_TRANSFER", // BANK_TRANSFER | CASH | CHEQUE | ONLINE_CARD
      "paidAt": "…", // timestamp
      "referenceNumber": "BOC-TRX-88213", // nullable
      "notes": null,
      "paidBy": "Admin User",
      "createdAt": "…",
    },
  ],
}
```

`targetQuantity` and `completedQuantity` were removed from the rows in `38cf43c`, and the rate and amount became nullable: the earlier schema dropped every row. The app keys rows by `assignmentItemId ?? assignmentId`.

Lists are newest first. Both arrays are validated item by item. Errors: `401`, `403` (not an employee), `404 Employee not found`. Admins record payments with `POST /api/v1/admin/employees/:id/payments` (`RecordEmployeePaymentDto`: `amount` > 0 with up to 2 decimals, optional `paymentMethod`, `referenceNumber`, `notes`, `paidAt`); the app never calls it.

### 11.2 How the screens use it

| Screen value                                     | Source                                                                                                                                                                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Available to withdraw (Home, Earnings, Withdraw) | `remainingBalance` minus requests still pending (mock only; always 0 against the real backend)                                                                                                                                             |
| Home "Approved X – withdrawn Y"                  | `totalEarned`, `totalPaid` (all time)                                                                                                                                                                                                      |
| Home Items / Accepted / Est. earnings            | this month: accepted pieces of reviewed work plus submitted pieces of pending work, accepted pieces of reviewed work, and approved + pending amounts (visible prices only)                                                                 |
| Earnings period ("1–9 Oct 2026", Change)         | client-side presets: this month (1st to today), last month, last 7 days, last 30 days                                                                                                                                                      |
| Estimated earnings / Approved earnings           | for the period: approved = Σ `earnedAmount` by `assignmentDate`; estimated = approved + pending, where pending = Σ `acceptedPayout` of my-tasks rows in `SUBMITTED` (Gap 24); hidden (null) amounts count as 0 and a note says so (Gap 32) |
| Daily allowances card                            | `expenseSummary.totalGiven` ("Received") and `pendingCount`; shown once either is non-zero; opens the allowances list (§11.3)                                                                                                              |
| Already withdrawn / Available                    | all time (`totalPaid`, available as above), so "Available" always matches Home and Withdraw                                                                                                                                                |
| Approved earnings by day (chart)                 | Σ `earnedAmount` per `assignmentDate` for each day of the period                                                                                                                                                                           |
| Earnings history rows                            | approved: one per `acceptedAssignments` row (items = accepted pieces); pending: one per `SUBMITTED` task (items = submitted pieces); amount "—" when hidden; order numbers shortened to "ORD-0142"                                         |
| Withdrawal history (real backend)                | `payments`, each "Paid", reference = `paymentNumber`, account column = the payment method                                                                                                                                                  |

### 11.3 Daily allowances

**`GET /api/v1/employee/expenses`** · Bearer · role EMPLOYEE · no query

```jsonc
{
  "count": 2,
  "expenses": [
    {
      "id": "…",
      "expenseNumber": "EXP-20261207-001",
      "expenseDate": "2026-12-07T00:00:00.000Z", // calendar date
      "amount": 1500,
      "currency": "LKR",
      "status": "PENDING", // PENDING | GIVEN | CANCELLED
      "paymentMethod": "CASH", // BANK_TRANSFER | CASH | CHEQUE | ONLINE_CARD (defaults to CASH even while pending)
      "givenAt": null,
      "referenceNumber": null,
      "notes": "Travel + lunch",
      "isOverdue": true, // PENDING on or after its day (Asia/Colombo)
    },
  ],
}
```

Newest first. An admin creates an allowance when assigning a day's work (`expenseAmount` on the assignment) and marks it given later; the same record appears on the task as `dailyExpense`. The app shows it on the task detail (Allowance row), as a card on the Earnings overview (from the salary's `expenseSummary`), and as **Earnings → Daily allowances**, a list from this endpoint (not in the designs; composed from the shared Card, Badge and list components). Errors: `401`, `403`.

---

## 12. Proposed endpoints and feature flags

`src/shared/config/features.ts` turns these on only when `EXPO_PUBLIC_USE_MOCK_API=true`. Each has an http api already written against the proposed path in `endpoints.proposed`, so enabling it later means confirming the shapes below with the backend team, then flipping the flag.

| Flag                 | Screens                                                         | Proposed endpoints (`endpoints.proposed`)                                                                                                                                                                                                                                                                                                   |
| -------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `passwordReset`      | Forgot password, Enter the code, New password (E 1.4–1.6)       | `POST /api/v1/auth/mobile/password-reset/request` `{ phone }` → `{ resendAfterSeconds, expiresInSeconds }`; `…/verify` `{ phone, code }` → `{ resetToken }`; `…/complete` `{ resetToken, newPassword }` → `{ message }`                                                                                                                     |
| `withdrawalRequests` | Withdraw, Review request, Request sent, Withdrawals (E 5.1–5.5) | `GET /api/v1/employee/withdrawals` → `{ withdrawals: [{ id, referenceNumber, amount, currency, status: PENDING \| PAID \| REJECTED, requestedAt, decidedAt, rejectionReason, payoutAccount: { bankName, bankCode, accountNumberLast4 } }] }`; `POST` same path `{ amount }` → one withdrawal, paid to the bank details on the profile (§16) |

The `payoutAccount` flag and the proposed `GET /employee/payout-account` were removed: on `dev` the bank details live on the user (§16.4).

Money requests are never queued offline: Submit request needs a connection.

---

## 13. Changes since `check/branch-91.5`

- `REJECTED` status with `rejectedAt` / `rejectionReason`, and `PATCH /orders/daily-assignments/:id/reject` for the employee.
- my-tasks adds `unitRate`, `estimatedPayout`, `completedPayout`, `acceptedPayout` (and `orderLine.unitRate`), plus `rejectedAt` / `rejectionReason`.
- `GET /employee/salary` (§11.1) and admin-recorded salary payments (`EmployeeSalaryPayment`).
- Submit-work now refuses a future assignment date and requires a signed photo URL; an EMPLOYEE's `acceptedQuantity` is ignored. Review refuses an already-reviewed row.
- Rate limiting (`@nestjs/throttler`), with a stricter limit on every login endpoint.
- `POST /employee/assignments/:id/submit-work` exists as an alias of the orders route; the app keeps using the orders route.
- The employee profile's `PATCH` is reachable (the 91.5 branch had a syntax error there), and the app uses it for Change password (§4.2).

---

## 14. Changes since `a3d3272` (backend `38cf43c`, 2026-12-07)

Read from `git -C ../backend diff a3d3272 38cf43c` (commits `c7553a6` "update backend issues", `d70e61e` "fix backend issues", `4b07630`, `38cf43c`). What changed for the app, and what the app does now:

| Change                                                                                                                                                                           | App before this update                                          | App now                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| my-tasks: `targetQuantity`, `completedQuantity`, `estimatedPayout`, `completedPayout` removed                                                                                    | schema required them → **every task dropped**                   | schema and `Task` model without them; title is the service; progress shows Done/Accepted (§5.2)        |
| my-tasks: `taskType`, `prdNumber`, `showPriceOnMobile`, `catalogOptions`, `items`, `dailyExpense`, SAMPLE `lines`                                                                | ignored                                                         | mapped (§8); shown on the task detail; drive the submit form                                           |
| submit-work: `completedQuantity` removed, `items[]` added, Σ > 0, `REVIEWED` refused                                                                                             | sent `completedQuantity` → **every submission failed with 400** | sends `items` per order line (or the single `acceptedQuantity` for SAMPLE); queue store migrated to v2 |
| signature / submit-work refuse a future assignment date                                                                                                                          | offered Submit on future tasks                                  | Submit hidden until the task's day, with a note                                                        |
| salary rows: `targetQuantity`/`completedQuantity` removed; rate/amount nullable; per-item rows; `expenseSummary`, `dailyExpenses`, payment `paymentType`/`salaryMonth`, `?month` | schema required them → **every approved row dropped**           | schema updated; rows keyed by item; hidden amounts shown as "—"; allowances card                       |
| `showPriceOnMobile` (default false) nulls every rate and payout                                                                                                                  | n/a                                                             | `TaskPayout` and earnings amounts are nullable; never shown as LKR 0                                   |
| `POST /auth/first-time-password`, `mustChangePassword` on login                                                                                                                  | not handled                                                     | Set your password screen (§3.5)                                                                        |
| `POST /auth/change-password` (current + new, min 8, `data: null`)                                                                                                                | used `PATCH /employee/profile { password }`                     | uses the new endpoint with a Current password field; wrong current password stays on the form          |
| `GET /employee/expenses`                                                                                                                                                         | n/a                                                             | Daily allowances list (§11.3)                                                                          |
| `GET /services` open to EMPLOYEE (active only)                                                                                                                                   | n/a                                                             | not used (Gap 35)                                                                                      |
| `STORAGE_DRIVER=local`, `/uploads` URLs                                                                                                                                          | URLs used as-is                                                 | `resolveMediaUrl` (§6.1)                                                                               |
| `Admin` merged into `User` (`adminId` column gone; phones normalised to `0…`)                                                                                                    | —                                                               | profile endpoints now 500 (Gap 30); the app falls back to the token's details                          |
| New-password minimum 8 (first-time, change)                                                                                                                                      | 6                                                               | 8 for every new password (the proposed reset flow too); sign-in still accepts 6                        |

Not adopted, on purpose: Decline (`PATCH …/reject`, unchanged since `a3d3272`; decision 2026-10-30), extra services from `GET /services` (Gap 35), the `?month` salary filter, and `GET /employee/groups` / supervisor group tasks (supervisor features; the app is employee-only).

---

## 15. Changes in `83d287c` (2026-12-09), the backend's answer to gaps 28–35

Read from `git -C ../backend diff 38cf43c origin/feature/tecnyne-10-14-2026-TEC9-91`, with the backend team's notes in `../Backend_Updates_For_Mobile.md`. Sections above still describe `38cf43c` where this table says otherwise.

| Change                                                                                                                                                                                                                                                                                                                              | Gap  | App now                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profile endpoints select `createdBy.userId` (and echo it as `adminId`): no more 500                                                                                                                                                                                                                                                 | 30 ✔ | Name and photo load again; nothing to change                                                                                                                                                             |
| Login with `mustChangePassword` returns a **15-minute** token (`expiresIn: "15m"`); while the flag is set every route except `POST /auth/change-password` answers **`403 Password change required before accessing this resource.`**; a restricted token used after the change gets `401 Temporary login token is no longer valid…` | 29 ✔ | The app still drops that token and uses `first-time-password`. **New:** a `403` with that message (an admin reset the password mid-session) ends the session; sign-in says "Your password was reset…"    |
| Deactivated account mid-session: **`403 Account is deactivated. Please contact your administrator.`** (was 401)                                                                                                                                                                                                                     | 14 ✔ | **New:** that `403` ends the session; sign-in says "Your account is inactive…". The backend's error filter does not pass the `code` field through, so the app matches the message (`sessionBlockReason`) |
| `POST /auth/change-password`: wrong / reused password → **`400`** (same messages); success returns a fresh 7-day token `{ accessToken, tokenType, expiresIn, mustChangePassword: false }`                                                                                                                                           | 31 ✔ | Messages map to the fields as before. **New:** the app stores the fresh token (`adoptAccessToken`)                                                                                                       |
| submit-work: only from `ACCEPTED` / `IN_PROGRESS`, else **`409`** (`This assignment must be accepted before submitting work.`, `Work has already been submitted for this assignment and is awaiting review.`, `…already been reviewed…`, `Cannot submit work for an assignment with status X.`)                                     | 9 ✔  | A `409` fails the queued item with the backend's message, **except** "already submitted", which the queue treats as done (a retry after a lost response) and refetches                                   |
| SAMPLE: photo optional, `items[]` or `acceptedQuantity`; `POST /employee/assignments/:id/submit-work` and `PATCH /quotations/samples/:id/submit` removed                                                                                                                                                                            | 28 ✔ | Unchanged: the app still sends a photo and the single count (product decision on the photo pending)                                                                                                      |
| Employees can no longer add a service the order does not have (`400`)                                                                                                                                                                                                                                                               | 35 ✔ | Unchanged: the app only offers the order's lines                                                                                                                                                         |
| Salary rows always carry `unitEmployeeRate` / `earnedAmount`, even with `showPriceOnMobile: false`; my-tasks still hides prices on open tasks                                                                                                                                                                                       | 32 ✔ | **Changed:** approved amounts are always shown; "—" and the hidden-rates note now come only from pending tasks                                                                                           |
| `?date` on my-tasks validated (`400`); `@MaxLength(500)` on `workerNotes`, item `notes`, `reviewNotes`, reject `reason`                                                                                                                                                                                                             | 13 ✔ | The app already limits notes to 500 and sends no `date`                                                                                                                                                  |
| Local-storage URL base: deployment setting only                                                                                                                                                                                                                                                                                     | 33   | `resolveMediaUrl` stays                                                                                                                                                                                  |
| Deferred by the backend: submitted vs approved count (26), target (27), placeholders, gaps 19–25, refresh/logout/me, pagination, single-task read, idempotency key, Swagger                                                                                                                                                         | —    | Workarounds above unchanged                                                                                                                                                                              |

### 15.1 Deployed server check (2026-12-10)

`node scripts/check-deployed-api.mjs [baseUrl]` sends one harmless request to every route the app uses, without signing in (an existing protected route answers `401`, a missing one `404 Cannot …`; the two public auth routes get a made-up identifier and an empty body). Against `http://3.88.233.218:3000` on 2026-12-10: **all 12 app routes hit**; the proposed password-reset, withdrawal and payout-account routes are still `404`; `GET /notifications` exists and `POST /employee/assignments/:id/submit-work` is gone, so the deployed build is `83d287c` or later. `first-time-password` validation already says "New password must be at least 8 characters long". Response shapes behind sign-in were not checked (no test account was used).

---

## 16. Changes on `dev` (`827fb5d`, 2026-12-18)

Read from `git -C ../backend diff 83d287c dev` (47 commits; most of them are admin modules: quotations, invoices, companies, inquiries, reports, app logs). Only what reaches the employee app is listed. The app was updated on 2026-12-18 in three phases (sessions, data, profile). Where this section and an earlier one disagree, this one wins.

### 16.1 Sessions (Gaps 1, 2, 14, 29)

| Change on `dev`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | App now                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Access tokens last **15 minutes** (`JWT_ACCESS_EXPIRES_IN`, default `15m`). Login, `first-time-password` and `change-password` also return a **`refreshToken`** (7 days, `JWT_REFRESH_EXPIRES_IN`). A login that must change its password gets a 15-minute token and **no** refresh token.                                                                                                                                                                                                                                                                                                                                                                   | Both tokens are kept in SecureStore (`shared/lib/secureStorage.ts`).                                                                                                                                                                                                                                                                                                                                                                                                  |
| **`POST /api/v1/auth/refresh`** · public · body `{ refreshToken }` (or the `gms_refresh_token` cookie, web only) · throttled 20 a minute → `{ accessToken, refreshToken, tokenType, expiresIn, user }`. The refresh token is **single-use**: every refresh rotates it, and sending a rotated one again revokes the whole session family (`401 Refresh token reuse detected. Session revoked.`). Other refusals: `401 Refresh token is required` / `Invalid refresh token` / `Refresh token has been revoked` / `Refresh token has expired` / `Account is inactive or not found` / `Password change required` / `Session invalidated due to password change`. | A `401` on any request renews once (`session.ts` `renewSession`), one renewal at a time across all requests (`createHttpClient` single-flight), then retries. A refused renewal (`401`/`403`) ends the session as before; a renewal that cannot be tried (offline, timeout, `5xx`, `429`) keeps the session and fails the request with that error, so the upload queue backs off and retries. The new pair is used from memory at once and saved refresh-token-first. |
| Access tokens carry a session id (`sid`); `JwtStrategy` refuses a token whose session is revoked or expired (`401 Session has been revoked or expired. Please sign in again.`), so a refresh invalidates the previous access token at once.                                                                                                                                                                                                                                                                                                                                                                                                                  | Requests in flight during a renewal get a `401`, see the token changed, and retry with the new one.                                                                                                                                                                                                                                                                                                                                                                   |
| **`POST /api/v1/auth/logout`** · Bearer (allowed while a password change is pending) · body `{ refreshToken? }` → `{ message }` (`data: null`). Revokes the session. `POST /auth/logout-all` revokes every session of the user (not used).                                                                                                                                                                                                                                                                                                                                                                                                                   | An explicit sign-out sends it in the background with the ended session's tokens (`authToken` request option), never awaited: signing out works offline. An expired session does not call it.                                                                                                                                                                                                                                                                          |
| `change-password` and `first-time-password` revoke **every** session of the user and return a new pair; a token issued before `passwordChangedAt` is refused (`401 Session invalidated due to password change. Please sign in again.`).                                                                                                                                                                                                                                                                                                                                                                                                                      | Change password adopts the returned pair at once (`adoptSessionTokens`, replaces `adoptAccessToken`), before any other request.                                                                                                                                                                                                                                                                                                                                       |
| The exception filter now passes a `code` through: `403 { code: "ACCOUNT_INACTIVE", error: "AccountInactive" }`, `403 { code: "PASSWORD_CHANGE_REQUIRED" }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `ApiError.code`; `sessionBlockReason` matches the code first and the message as a fallback.                                                                                                                                                                                                                                                                                                                                                                           |
| New passwords (`ChangePasswordDto`, `FirstTimePasswordDto`) need **8+ characters, an uppercase letter and a number**: `New password must contain at least one uppercase letter` / `…at least one number`. Wrong or reused current password is a `400` (since 83d287c). Admin-issued temporary passwords are now 12 random characters with symbols.                                                                                                                                                                                                                                                                                                           | `newPasswordRuleError` (`shared/utils/passwordStrength.ts`) in the Set password, Change password and (mock) New password forms; hint "Use at least 8 characters, with an uppercase letter and a number." Sign-in still accepts 6.                                                                                                                                                                                                                                     |

Known limit: if the network drops after the server rotated the refresh token but before the phone received the new one, the next renewal sends the old token, the backend revokes the family, and the user signs in again. Against a backend without refresh tokens (`83d287c`), login brings no `refreshToken`, a `401` ends the session as before, and sign-out calls nothing.

### 16.2 Tasks and submission

| Change on `dev`                                                                                                                                                                                                                               | App now                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `catalogOptions` lists only the services **assigned** to the employee on this task (from its items, else its order line), no longer every line of the order. `serviceCode` dropped.                                                           | The submit form shows one field per assigned service; the detail screen shows "Assigned services" before submission.                                          |
| `items` are created **when the work is assigned**, at 0 pieces. submit-work records the sent counts and keeps assigned services left out at 0. Items lost `orderLineId`, `unitEmployeeRate`, `serviceCode`, `notes`.                          | "Work recorded" hides 0-piece rows.                                                                                                                           |
| `orderLine` lost `lineNumber`, `serviceCode`, `unitRate`; `rejectedAt` removed (accept/reject responses still carry it). SAMPLE tasks lost `sampleNumber` (now in `orderNumber`), `quotationId`, `quotationNumber`, lines' `quotationLineId`. | Removed from the zod schemas (`tasks/data/dto.ts`) and the mock.                                                                                              |
| SAMPLE tasks carry a **`dailyExpense`**: the job's pay (`jobSalary`) is now a daily allowance, shown only when `showPriceOnMobile`; `acceptedPayout` is the job's pay once submitted. Sample jobs may be submitted **without a photo**.       | Sample tasks: "Daily expense" row, Submit opens the form directly (no camera), the queue skips the photo step. They are left out of pending earnings (§16.3). |
| Employee accept / reject / submit-work answer a slim object: `{ id, taskType, orderId, status, assignmentDate, acceptedAt, submittedAt, rejectedAt, rejectionReason, acceptedQuantity, customerSignatureUrl, workerNotes }`.                  | `dailyAssignmentSchema` matches it; only `id`, `status` and `acceptedAt` are read.                                                                            |
| Submitting a service that is not assigned is refused (`400`).                                                                                                                                                                                 | Only assigned services are offered.                                                                                                                           |

### 16.3 Earnings and allowances (Gaps 24, 32)

| Change on `dev`                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | App now                                                                                                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /employee/salary` no longer lists sample jobs (their pay is an allowance). Removed: `employee`, `dailyExpenses`, and the rows' `customerName`, `branchName`, `garmentDescription`, `serviceCode`, `unitEmployeeRate`, `reviewedAt`, `workerNotes`, `reviewNotes`, `customerSignatureUrl`. Added: `salarySummary.overpaidAmount` (paid ahead of approved work) and `expenseSummary.totalPending`. `currency` comes from the company profile. An invalid `?month` is a `400`. | Schemas trimmed; `Salary.summary.overpaid` and `AllowanceSummary.totalPending` read (overpaid is not shown yet: needs a design decision). Pending and estimated earnings count ORDER tasks only. The Earnings allowance card reads "2 pending · LKR 3,000". |
| `GET /employee/expenses` rows carry `sourceType`: `ORDER`, `SAMPLE` or `GENERAL`. Several allowances a day are allowed; pending allowances not linked to a task are hidden.                                                                                                                                                                                                                                                                                                      | Allowance rows start with "Task day", "Sample job" or "General".                                                                                                                                                                                            |

### 16.4 Profile, teams, bank details, photo (Gaps 20, 23, 34)

| Change on `dev`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | App now                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /employee/profile` returns `bank`, `branch`, `accHolder`, `accNumber` (the full number).                                                                                                                                                                                                                                                                                                                                                                                                              | The mapper keeps only the **last 4 digits** (`Profile.accountNumberLast4`); the full number is never held or persisted. Profile shows "Bank •••• 4567".                                                                 |
| `PATCH` / `PUT /employee/profile` take `UpdateOwnProfileDto`: `name` (≤ 120, not blank: `400 Name cannot be empty`), `imageUrl` (http(s) or `/uploads`, ≤ 500), `nic` (≤ 30), `age` (16–100 or null), `gender` (`MALE`/`FEMALE`/`OTHER`, case variants, `M`/`F`, `''`), `email` (≤ 160), `bank`/`branch`/`accHolder` (≤ 120), `accNumber` (≤ 40). **`phone` and `password` are refused** (`400 property … should not exist`). Blank strings clear a field. Answer: `{ message, user }` → `data: { user }`. | Edit personal details (gender as three chips) and Bank details screens; a dialog asks for bank details once per sign-in while incomplete. A blank account number keeps the saved one.                                   |
| `GET /employee/groups` (EMPLOYEE) → `{ count, groups: [{ id, name, isActive, supervisor: { id, userId, name, phone, imageUrl }, tasks: […] }] }`.                                                                                                                                                                                                                                                                                                                                                          | Profile shows Team and Supervisor (active groups). Gap 20 closed for the profile; the task detail still has no supervisor (Gap 25).                                                                                     |
| `POST /api/v1/storage/profile-picture` (also `PATCH`/`PUT`) · multipart `file` · 5 a minute → `data` is the upload result `{ url, key, originalName, size, mimeType }` (the interceptor unwraps the handler's own `data`); the user's `imageUrl` is updated.                                                                                                                                                                                                                                               | Profile → Change photo: the in-app **front camera** (camera-only, no gallery; decision 2026-12-18), compressed like a tally sheet, online only; the profile is refetched afterwards.                                    |
| No payout-account endpoint: bank details on the user are the payout account.                                                                                                                                                                                                                                                                                                                                                                                                                               | The proposed `GET /employee/payout-account`, its screen and the `payoutAccount` flag were removed. The Withdraw "Payout to" card is built from the profile; the proposed withdrawal request is `{ amount }` only (§12). |

### 16.5 Files and photos

| Change on `dev`                                                                                                                                                                                                                                                                                                                                          | App now                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage defaults to **Cloudflare R2** (`STORAGE_DRIVER=r2`, S3-compatible), private bucket. Unless a custom domain is set, every storage URL in a JSON response is replaced by a **pre-signed link** that expires (`signedUrlTtlSeconds`, default 1 hour, 60 s–24 h). submit-work strips the signature from a signed `customerSignatureUrl` it receives. | Images are cached by the object's address without the signature (`shared/utils/mediaCacheKey.ts`, expo-image `cacheKey`), so a cached photo still shows after its link expires; queries refetch on focus for fresh links. The signed URL from the photo upload is sent back as is. |
| Signature photos are stored under `orders/<orderId>/signatures/<employeeId>/`, profile pictures under `users/<id>/profile/`.                                                                                                                                                                                                                             | Nothing to do.                                                                                                                                                                                                                                                                     |

### 16.6 Deployed server check (2026-12-18)

`node scripts/check-deployed-api.mjs` now also probes `POST /auth/refresh` (public: `{}` → `401 Refresh token is required`), `POST /auth/logout`, `GET /employee/groups`, `POST /storage/profile-picture`, and the `dev` marker `POST /auth/logout-all`; the payout-account probe was dropped. Against `http://3.88.233.218:3000` on 2026-12-18: **14 of 16 app routes hit; `/auth/refresh` and `/auth/logout` answer `404`**, and `logout-all` is missing, so the hosted server runs **`83d287c` or later, not `dev`**. Until `dev` is deployed there: sessions behave as on 83d287c (no refresh token; see §16.1), and **saving bank details fails** (83d287c's profile update refuses the bank fields), while groups and the profile-picture upload already exist.
