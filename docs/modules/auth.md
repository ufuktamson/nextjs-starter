# Auth module (optional)

Email and password sign-in, registration and sign-out against a REST API that implements
`contracts/openapi.json` (the reference auth API of engineering-standards), with access and refresh
tokens. Removable at initialization; it adds no package.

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

## Session cookie

- One cookie, `__Host-<cookiePrefix>-session` (`site.identity.json`): `HttpOnly`, `Secure`,
  `SameSite=Lax`, `Path=/`, no `Domain`, expiring with the refresh token. The `__Host-` prefix
  stops subdomains from setting it.
- The value is the token pair, user ID and expiry times, encrypted with AES-256-GCM
  (`v1.<iv>.<ciphertext+tag>`). The key is derived with HKDF from `SESSION_SECRET`; the cookie name
  is authenticated data, so a value cannot be moved to another cookie. Tampered, truncated or
  wrongly keyed values read as "signed out".
- Tokens never reach browser JavaScript. Client Components ask `/api/auth/session` for the user.
- `SESSION_SECRET` is required in production. Elsewhere a random key per server process is used,
  so development sessions end when the server restarts. No default secret exists anywhere.
- Browsers treat `http://localhost` as a secure context, so the `Secure` cookie works in
  development and Playwright without TLS.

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

Refresh outcomes follow the contract's client behavior:

| API answer                          | Result                                                                                                                                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New token pair                      | Cookie rewritten                                                                                                                                                                 |
| `REFRESH_TOKEN_SUPERSEDED`          | Another request rotated first: re-read the cookie once; the refresh route redirects to itself once (`retried=1`) so the browser sends the winner's cookie; then the session ends |
| `REFRESH_TOKEN_INVALID`, `…_REUSED` | Cookie cleared, sign-in page                                                                                                                                                     |
| Network error or 5xx                | Session kept; sign-in page with `reason=unavailable`                                                                                                                             |

**Concurrency:** refreshes are single-flight per refresh token within the server process (keyed by
a SHA-256 of the token), with a 10-second memo of the result, so parallel requests and tabs share
one rotation. Across several server instances, `REFRESH_TOKEN_SUPERSEDED` and the API's reuse
grace window handle the race.

## Account isolation

- Signing in or registering revokes the token family of any previous session in the same browser,
  whichever account it belonged to; one browser never holds two families.
- The layout wraps the client tree in `AccountBoundary`, keyed by an opaque hash of the user ID:
  when the account changes, client state (including the query cache) is discarded.

## Cross-site requests

Server Actions are protected by Next.js's Origin check (Playwright replays the sign-in action from
another origin and expects a rejection). The refresh route is a `GET` that only rotates the
caller's own tokens and returns to a validated same-origin path (`safeReturnTo` rejects absolute,
protocol-relative, backslash and `/api/` targets).

## Configuration

| Variable         | Default (development and tests) | Production                     |
| ---------------- | ------------------------------- | ------------------------------ |
| `AUTH_API_URL`   | `http://127.0.0.1:4010`         | Required, absolute URL         |
| `SESSION_SECRET` | Random per process              | Required, 32+ bytes, base64url |

## Local stub

`npm run auth:stub` starts `scripts/auth-stub-server.mjs` (Node.js built-ins only, in memory) on
`http://127.0.0.1:4010` with the demo user `demo@example.com` / `demo-password`. It implements the
contract, including rotation, reuse detection with a grace window and rate limiting. With
`AUTH_STUB_CONTROL=true` it also offers `POST /__stub/access-tokens/expire`, which Playwright uses
to test refresh. It is never bundled and never for production
([ADR-0004](../adr/0004-local-auth-stub-server.md)).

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
  cross-origin action replay.

## Removing it

`npm run init` without `auth` deletes `src/features/auth`, the sign-in, register and account
routes, `/api/auth`, `contracts/`, the stub and its tests, this page and the auth ADRs, the
`auth:stub` script, the auth environment variables and the tagged lines in the layout, proxy and
instrumentation.
