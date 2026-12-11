# ADR-0009 — Authenticated session selector and forwarded client address

- Status: Accepted under the owner's Phase 4 instruction
- Date: 2026-12-11
- Amends: [ADR-0008](0008-auth-session-generations.md)

ADR-0008 keeps one encrypted credential cookie per browser session generation and a selector
cookie that names the active generation. Three gaps remained:

- **The selector was not authenticated.** A delayed response could leave an inert credential behind
  after sign-out, and a selector holding only the bare generation could select it again.
- **Lagging tabs went to sign-in.** When several tabs refreshed together, a losing tab's single
  follow-up could reach the server before the browser stored the winning cookie. The tab then went to
  sign-in although the session was valid.
- **Rate limits were global.** Integration with the NestJS API showed that every web visitor reached
  the API from this server's address, so its per-client rate limits applied to all visitors at once.

Decision:

- The selector is `<generation>.<HMAC-SHA-256>`, keyed through HKDF from `SESSION_SECRET`. A selector
  this server did not issue selects nothing.
- `/api/auth/session` and `/api/auth/refresh` expire the session cookies a request carries that its
  selector does not select. Only names the request sent are expired, and never the selector.
  Cookies written by a concurrent sign-in are therefore safe.
- A follow-up refresh that still carries a token this process rotated moments ago gets one more
  follow-up. It never rotates and never writes a cookie; after it, the tab goes to sign-in as before.
- With `AUTH_FORWARD_CLIENT_ADDRESS=true`, the incoming `X-Forwarded-For` is forwarded to the auth API.
  It is off by default, because a directly exposed server would forward client-chosen values. Enable it
  only behind a reverse proxy that sets the header, and configure the API to trust only this server.

Consequences: sessions issued with the earlier selector format need a new sign-in. The
single-process deployment limit of ADR-0008 is unchanged. See the [auth module](../modules/auth.md).
