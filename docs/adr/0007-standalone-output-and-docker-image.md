# ADR-0007: Standalone output and a minimal Docker image

- Status: Accepted
- Date: 2026-12-10
- Scope: nextjs-starter

## Context

The app is self-hosted without a hosting platform. The production server must start from a small
artifact, run as a non-root user and fail fast on bad configuration.

## Decision

- `output: 'standalone'`; `npm run build` copies static assets into the standalone folder, and
  `npm start` runs `server.js` from it.
- A multi-stage `Dockerfile` on `node:26.15.0-bookworm-slim` pinned by digest: dependencies, build,
  then a runtime stage with only the standalone output, user `node`, `HEALTHCHECK` on
  `/api/health`, no build-time secrets.
- `HOSTNAME=0.0.0.0` in the image. Verified on 2026-12-10 with Next.js 16.5.1: with
  `HOSTNAME=127.0.0.1`, the standalone server builds absolute rewrite URLs from it and the locale
  rewrites answer `307` to themselves in a loop; unset or `0.0.0.0` works. Spoofed `Host` and
  `X-Forwarded-Host` headers did not change redirects.
- `compose.yaml` runs the web app only, with a read-only root filesystem, no capabilities and
  `no-new-privileges`.

## Consequences

The image is about 430 MB (uncompressed). The server must not be bound to loopback directly;
restrict access with a reverse proxy or firewall.
