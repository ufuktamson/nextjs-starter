# Auth module (optional)

Email and password sign-in, registration and sign-out against a REST API that implements
`contracts/openapi.json` (the reference auth API of engineering-standards), with access and refresh
tokens. Removable at initialization; it adds no package.

Registration uses the shared 12–128 character password rule. Existing-account sign-in
continues to accept shorter passwords. The client translates server-side registration
validation, including rejected common passwords. The local stub exercises a representative
common-password rejection. NestJS owns the production password policy.

## Operations

| Operation         | Contract                         | In this app                                      |
| ----------------- | -------------------------------- | ------------------------------------------------ |
| Sign in           | `POST /v1/auth/sessions`         | `signIn` Server Action                           |
| Register          | `POST /v1/users`, then sign in   | `register` Server Action                         |
| Refresh           | `POST /v1/auth/sessions/refresh` | `/api/auth/refresh` Route Handler, `withSession` |
| Sign out (revoke) | `POST /v1/auth/sessions/revoke`  | `signOut` Server Action                          |
| Current user      | `GET /v1/users/me`               | `requireUser()`, `/api/auth/session`             |

All API calls use native `fetch` with `cache: 'no-store'`, a timeout and the request ID
(`src/features/auth/api/auth-api.ts`).

## Session cookies

- The browser's active generation is selected by `__Host-<cookiePrefix>-session`, whose value is
  `<generation>.<HMAC>` (HMAC-SHA-256 with a key derived from `SESSION_SECRET`): a selector this
  server did not issue selects nothing. Only sign-in, registration and sign-out Server Actions can
  change it ([ADR-0009](../adr/0009-authenticated-selector-and-client-address.md)).
- A separate `__Host-` cookie named for that generation holds the token pair, user ID and expiry
  times. It uses AES-256-GCM with a fresh random nonce and a key derived with HKDF from
  `SESSION_SECRET`. The cookie name is authenticated data, which binds the credential to its
  generation. Credentials expire with the refresh token. The selector lasts at most 30 days.
- Both use `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` and no `Domain`. Browser JavaScript only
  receives the public user from `/api/auth/session`. On `http://localhost`, Chromium accepts the
  `Secure` cookies for development and Playwright.
- Only the request that won a rotation can rewrite its generation's credential. A response delayed
  across a sign-in or sign-out can leave an inert credential of an earlier generation. It cannot
  restore the previous selector. `/api/auth/session` and `/api/auth/refresh` expire such cookies,
  but only the ones the request itself carried. A new generation written by a concurrent sign-in is
  never touched.
- `SESSION_SECRET` is required in production. Development defaults to a random per-process key.
  Changing the key or upgrading from an earlier cookie or selector format requires signing in again.

## Who refreshes

Server Components cannot set cookies, so they never refresh:

1. `requireUser()` redirects to sign-in (`307`) without a session.
2. With an expired access token, or one the API rejects, it redirects to
   `/api/auth/refresh?returnTo=<page>`.
3. That Route Handler refreshes, sets the cookie and answers `303` back to the page. If the access
   token had not expired yet, it first asks the API whether it is still accepted: an accepted
   token is not rotated, a rejected one is refreshed, and if even the new token is rejected the
   session ends instead of redirecting in a loop.

Route Handlers and Server Actions use `withSession`, which refreshes in place and retries an
operation once after `ACCESS_TOKEN_INVALID`.

Refresh outcomes follow the shared API contract:

| API answer                                      | Result                                                                                                                                                                                                                                              |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New token pair                                  | The winning request updates its generation's credential. Waiting requests can use the result without writing it.                                                                                                                                    |
| `REFRESH_TOKEN_SUPERSEDED`                      | The page flow requests a fresh browser snapshot once (`retried=1`). Without an accepted credential it goes to sign-in. The session endpoint returns a recoverable `409`. Neither path clears cookies or retries the same rotation on the follow-up. |
| `REFRESH_TOKEN_INVALID`, `REFRESH_TOKEN_REUSED` | A marker retires only the presented generation and refresh token. The page goes to sign-in and the session endpoint returns `401`. A successor credential is unaffected by the marker.                                                              |
| Network error or 5xx                            | Session kept. The page goes to sign-in with `reason=unavailable`.                                                                                                                                                                                   |

**Concurrent tabs.** One tab's request wins the rotation and writes the cookie. The others answer
with one follow-up (`retried=1`). That follow-up may leave before the browser stored the winning
cookie and still carry the old token. If this process rotated exactly that token within the last
10 seconds, it gets one more follow-up (`retried=2`) instead of going to sign-in. Follow-ups never
call the API to rotate and never write cookies.

**A lost winning response.** The API rotated the token, but the response carrying the new pair never
reached the browser (connection dropped). The browser still holds the old credential:

- **Within 10 seconds,** this process answers with the remembered pair but does not write it, and the
  follow-ups end at sign-in.
- **Later,** the API answers `REFRESH_TOKEN_SUPERSEDED` inside its grace window, or
  `REFRESH_TOKEN_REUSED` after it, which revokes the family.

The browser must sign in again. No token is exposed, and the lost pair is never used.

Use one Next.js process with auth enabled. The process shares a refresh per
token and briefly remembers successful results for waiters. Separate processes have independent
coordinators. The shared API allows one winner, returns `SUPERSEDED` within its grace window, and
can revoke the family on stale reuse after that window. Across instances the browser can still
need to sign in again. Replica-wide single-flight requires shared coordination and verification.

## Account isolation

- Signing in or registering creates a new generation and attempts to revoke the previous
  family's refresh tokens. Sign-out clears the selector even if upstream revocation fails.
  The API contract bounds the remaining lifetime of access tokens already issued.
- The layout wraps the client tree in `AccountBoundary`, keyed by an opaque hash of the user ID:
  when the account changes, client state (including the query cache) is discarded.

## Cross-site requests

Server Actions are protected by Next.js's Origin check (Playwright replays the sign-in action from
another origin and expects a rejection). The refresh route is a `GET` that only rotates the
caller's own tokens and returns to a validated same-origin path (`safeReturnTo` rejects absolute,
protocol-relative, backslash and API targets, including after path normalization).

## Configuration

| Variable                      | Default (development and tests) | Production                                                   |
| ----------------------------- | ------------------------------- | ------------------------------------------------------------ |
| `AUTH_API_URL`                | `http://127.0.0.1:4010`         | Required, absolute URL                                       |
| `SESSION_SECRET`              | Random per process              | Required, 32+ bytes, canonical unpadded base64url            |
| `AUTH_FORWARD_CLIENT_ADDRESS` | `false`                         | `true` only behind an edge that overwrites `X-Forwarded-For` |

The auth API limits sign-in and registration per client. Without forwarding, visitors share the
web server's limit. Enable forwarding only after configuring the
[trusted edge and exact API peers](../deployment.md#forwarding-the-visitor-address-to-the-auth-api).

## Local stub

Generated standalone projects default to **Local demo** when you omit `localApiUrl`.
Run `npm run dev` and open **Sign in**.
Use `demo@example.com` / `demo-password`. The app command starts the in-memory API on a free loopback port. Accounts reset on exit.
Choosing a real API keeps it separate. Start that server first (`npm run dev` for a new NestJS project), then register.
The full stack uses its own API. The manual `npm run auth:stub` command remains available for tests on port 4010.

`npm run auth:stub` starts `scripts/auth-stub-server.mjs` (Node.js built-ins only, in memory) on
`http://127.0.0.1:4010` with the demo user `demo@example.com` / `demo-password`. It implements the
contract, including rotation, reuse detection with a grace window and rate limiting. With
`AUTH_STUB_CONTROL=true` it also offers `POST /__stub/access-tokens/expire`, which Playwright uses
to expire access tokens for a single test account. It is never bundled and never for production
([ADR-0004](../adr/0004-local-auth-stub-server.md)).

## Against a real API

`npm run test:e2e:live` runs `e2e-live/` against the API at `LIVE_API_URL` instead of the stub: run
`npm run build` first. It covers registration with server-side password errors in each enabled locale
(the Turkish steps are removed with the locale), sign-out, account switching, refresh after real access-token expiry across tabs, a trusted-edge
rate-limit check, and fresh sign-in after an API outage. The outage test takes
`LIVE_API_STOP_COMMAND` and `LIVE_API_START_COMMAND` as JSON arrays with the executable first and
each argument as a separate string. The engineering-standards integration runner provides them.

## Contract types

`src/features/auth/api/types.ts` is written by hand; `contract.test.ts` checks it against
`contracts/openapi.json` ([ADR-0005](../adr/0005-hand-written-contract-types-with-a-contract-test.md)).

## Tests

- Unit: cookie codec (round trip, tamper, wrong key, wrong cookie name), return-path validation,
  schemas, refresh coordinator.
- Integration (Vitest against the real stub over HTTP): sign-in, registration, current user,
  refresh, concurrent refresh, superseded, reused and invalid tokens, rejected unexpired tokens,
  account isolation, sign-out, unavailable API.
- Playwright: protected redirect, sign-in, cookie attributes, validation and credential errors,
  registration, sign-out, transparent refresh, concurrent tabs, revoked previous session,
  delayed refresh after sign-out or account switch, cross-origin action replay.

## Removing it

`npm run init` without `auth` deletes `src/features/auth`, the sign-in, register and account
routes, `/api/auth`, `contracts/`, the stub and its tests, this page and the auth ADRs, the
`auth:stub` script, the auth environment variables and the tagged lines in the layout, proxy and
instrumentation.
