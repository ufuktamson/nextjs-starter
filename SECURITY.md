# Security policy

## Reporting a vulnerability

Report suspected vulnerabilities privately to the repository owner, for example through the
hosting platform's private vulnerability reporting once the repository is published. Do not open a
public issue. Include the affected version or commit, the steps to reproduce and the impact you
expect. You will receive an acknowledgement and, when a fix is released, credit if you want it.

## Supported versions

Only the latest commit on the default branch receives fixes.

## Security design

What this app does by default, and where it is implemented:

- **Headers:** a per-request nonce-based Content Security Policy with `frame-ancestors 'none'`,
  HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and `X-Frame-Options`
  (`src/proxy.ts`, `src/core/security/`). See [docs/architecture.md](docs/architecture.md#security).
- **Configuration:** server variables are validated at startup; an invalid deployment stops
  instead of serving errors. Secrets are never `NEXT_PUBLIC_*`.
- **Requests:** state-changing Route Handlers check `Origin`; Server Actions are protected by
  Next.js's Origin check.

<!-- @module uploads:start -->

- **Uploads:** size-, type- and content-checked, hashed and never stored.

<!-- @module uploads:end -->
<!-- @module auth:start -->

- **Sessions:** tokens live only in an AES-256-GCM encrypted `__Host-` cookie (`HttpOnly`,
  `Secure`, `SameSite=Lax`); they never reach browser JavaScript. Signing in revokes the previous
  session in the same browser. See [docs/modules/auth.md](docs/modules/auth.md).

<!-- @module auth:end -->

- **Logs:** JSON lines with central redaction of passwords, tokens, secrets, cookies and
  authorization headers (`src/core/logging/redact.ts`).
- **Supply chain:** lockfile installs, install scripts denied unless reviewed (`allowScripts`),
  `npm audit` and `npm audit signatures` in CI, Gitleaks over the full history, actions pinned to
  commit SHAs, Renovate updates.
- **Container:** non-root user, no build-time secrets, read-only root filesystem in
  `compose.yaml`, health check.

Keep Next.js on a patched release: security releases are not merged automatically
([renovate.json](renovate.json)).
