# ADR-0003: Encrypted cookie session with a refresh Route Handler

- Status: Superseded by [ADR-0008](0008-auth-session-generations.md)
- Date: 2026-12-10
- Scope: nextjs-starter (auth module)

## Context

The reference auth API issues an access token and a rotating refresh token. Tokens must not reach
browser JavaScript, and the app must not need a server-side session store. Server Components can
read cookies but cannot set them.

## Decision

- The whole session (token pair, user ID, expiries) is one AES-256-GCM encrypted `__Host-` cookie,
  `HttpOnly`, `Secure`, `SameSite=Lax`. The key is derived with HKDF from `SESSION_SECRET`; the
  cookie name is authenticated data.
- Server Components never refresh. They redirect to `GET /api/auth/refresh?returnTo=…`, which
  refreshes, sets the cookie and redirects back with `303`. The route lives under `/api` so that
  locale routing does not apply to it (the phase specification wrote `/auth/refresh`).
- Refresh is single-flight per refresh token in the process, with a 10-second memo.
  `REFRESH_TOKEN_SUPERSEDED` re-reads the cookie once and otherwise redirects back once with a
  marker parameter.
- When the API rejects an access token before its recorded expiry, the refresh route verifies it,
  refreshes, and ends the session if the new token is rejected too, so that a page and the
  refresh route never redirect to each other in a loop (found by Playwright on 2026-12-10).
- Signing in revokes the previous session's token family in the same browser.

## Alternatives considered

- A server-side session store: needs a database or cache, which the starter must not require.
- Refreshing in the proxy: the proxy runs for every request, including prefetches, and would add
  an API call to the critical path; errors there are hard to present.
- Tokens in `localStorage` or readable cookies: exposed to any script injection.

## Consequences

The cookie is about 1 KB. Changing `SESSION_SECRET` signs everyone out. The `GET` refresh route can
be triggered cross-site with `SameSite=Lax`; it only rotates the caller's own tokens and returns to
a same-origin path.
