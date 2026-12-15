# Next.js Starter

A self-hosted Next.js 16 App Router app (React 19, TypeScript, Node.js 26) with server-first
pages, English and Turkish routing, light and dark themes, typed configuration, strict security
headers and a Docker image.

<!-- @setup:start -->

Part of [Tamson Starter Kits](https://ufuktamson.github.io/tamson-starter-kits/). This README describes the starter; run `npm run init` to
turn it into your own project (site identity, locales, optional modules). Initialization rewrites
this file's title and first paragraph and removes the sections marked as starter-only. The
[Next.js Starter guide](https://ufuktamson.github.io/tamson-starter-kits/docs/nextjs.html) explains each technology and feature.
To create a project in one step, run `npm create tamson-app -- my-site --starter nextjs`
([create-tamson-app](https://www.npmjs.com/package/create-tamson-app)).

<!-- @setup:end -->

## Prerequisites

- Node.js 26.15 or later 26.x (`.nvmrc`) and npm 11
- For end-to-end tests: Playwright's Chromium (`npx playwright install chromium`) or an installed
  Google Chrome (`PLAYWRIGHT_CHANNEL=chrome`)
- Optional: Docker, for the production image

No hosted service or account is required to build, test or run the app.

<!-- @setup:start -->

## Create your project

```sh
git clone <this repository> my-site && cd my-site
git remote remove origin             # optional: start your own history
npm ci
npm run init                         # prompts; or: npm run init -- --config init.json
git add -A && git commit -m "chore: initialize project"
```

`npm run init` validates the inputs, refuses to run on a dirty tree or twice, builds the new
project in a temporary copy, runs `npm run validate` there, checks that no trace of removed modules
or locales is left, and only then applies it. A failure before the apply step leaves your files
untouched. Details: [docs/initialization.md](docs/initialization.md).

Example `init.json` (all fields required; `modules` lists the optional modules to keep):

```json
{
  "displayName": "Açık Portal",
  "packageName": "acme-portal",
  "description": "Customer portal for Acme.",
  "copyrightHolder": "Acme Field Services Ltd",
  "siteUrl": "https://portal.acme.dev",
  "locales": ["en", "tr"],
  "cookiePrefix": "acme",
  "modules": ["auth", "query", "state", "uploads", "telemetry"]
}
```

<!-- @setup:end -->

## Quick start

After generation, run `npm run dev`. The install and setup steps below are for a fresh clone.

```sh
nvm install && nvm use               # Node.js from .nvmrc (or fnm use / volta)
npm ci
npm run setup                        # creates .env.local with a generated local secret
npm run dev                          # http://localhost:3000 (checks the port first)
```

`npm run setup` never overwrites `.env.local`; without one, development defaults apply. When 3000 is busy, the default development command selects a free port and matching local origin. Use `npm run dev -- --port 3100` to select a port. This takes precedence over `PORT`. A custom `SITE_URL` stays authoritative. Production mode needs configuration:

```sh
npm run build && npm start           # standalone server on port 3000
docker compose up --build            # Compose reads .env in the project directory
```

<!-- @module auth:start -->

### Sign-in

Generated standalone projects default to **Local demo** when you omit `localApiUrl`.
Run `npm run dev` and open **Sign in**.
Use `demo@example.com` / `demo-password`. The app command starts the in-memory API on a free loopback port. Accounts reset on exit.
Choosing a real API keeps it separate. Start that server first (`npm run dev` for a new NestJS project), then register.
The full stack uses its own API. The manual `npm run auth:stub` command remains available for tests on port 4010.

See [docs/modules/auth.md](docs/modules/auth.md).

<!-- @module auth:end -->

The home page groups working examples by purpose. Its layout and copy live in
`src/features/home`, and optional sections are wired in `src/app/[locale]/(main)/page.tsx`.
Replace the demo content there as you build. To add a language, register it in
`src/core/i18n/locales.ts` and add matching message catalogs in `messages/` and each feature.
Before deploying, set the public HTTPS origin in `SITE_URL` as described in
[deployment](docs/deployment.md).

## Scripts

| Script                               | Purpose                                                                       |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| `npm run dev`                        | Development server                                                            |
| `npm run build` / `npm start`        | Standalone production build / production server                               |
| `npm run validate`                   | Format check, lint, typecheck, Knip, Vitest with coverage, script tests       |
| `npm run lint` / `npm run typecheck` | ESLint (zero warnings) / route types and `tsc --noEmit`                       |
| `npm test` / `npm run test:coverage` | Vitest unit, integration and component tests                                  |
| `npm run test:scripts`               | Node tests for `scripts/`                                                     |
| `npm run test:e2e`                   | Playwright journeys and axe checks against the production build (build first) |
| `npm run format`                     | Prettier                                                                      |
| `npm run knip`                       | Unused files, exports and dependencies                                        |
| `npm run auth:stub`                  | Local auth API stub <!-- @module auth -->                                     |

<!-- @setup:start -->

Starter-only script, removed by initialization: `npm run init`.

<!-- @setup:end -->

## What is included

- **Pages:** Home, Settings (language and theme) and a validated feedback form (React Hook Form
  and Yup in the browser, the same schema again in a Server Action), with loading, error and
  not-found states, a skip link and keyboard-visible focus.
- **Locales:** English at `/`, other enabled locales under `/<code>`, chosen from the address, the
  locale cookie or `Accept-Language`.
  Turkish at `/tr` is the included example. <!-- @locale tr -->
- **Security:** a per-request nonce-based Content Security Policy and other security headers,
  Origin checks, startup configuration validation, redacted JSON logs ([SECURITY.md](SECURITY.md)).
- **Optional modules**, each removable at initialization:
  - `auth`: sign-in, registration and sign-out with an encrypted session cookie. <!-- @module auth -->
  - `query`: TanStack Query and a live service-status widget. <!-- @module query -->
  - `state`: shared client state for dismissible tips. <!-- @module state -->
  - `uploads`: file upload with progress to a checked Route Handler. <!-- @module uploads -->
  - `telemetry`: OpenTelemetry traces over OTLP/HTTP. <!-- @module telemetry -->

## Configuration

Copy `.env.example` to `.env.local` to override values locally. Server variables are validated
when the server starts; variables prefixed with `NEXT_PUBLIC_` are compiled into the browser bundle
and are **public**.

| Variable                      | Values                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- |
| `SITE_URL`                    | Public origin; defaults to `siteUrl` in `site.identity.json` in production unless that is a placeholder |
| `LOG_LEVEL`                   | `fatal`, `error`, `warn`, `info` (default), `debug`, `trace`                                            |
| `NEXT_PUBLIC_APP_ENV`         | `development`, `preview`, `production` (build time)                                                     |
| `AUTH_API_URL`                | Auth API base URL; required in production <!-- @module auth -->                                         |
| `SESSION_SECRET`              | Cookie encryption key, base64url, 32+ bytes; required in production <!-- @module auth -->               |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | OTLP/HTTP endpoint; unset turns telemetry off <!-- @module telemetry -->                                |
| `OTEL_SERVICE_NAME`           | Service name on spans <!-- @module telemetry -->                                                        |

Site identity (display name, public origin, cookie prefix) lives in `site.identity.json`.

## Documentation

- [docs/architecture.md](docs/architecture.md): layers, rendering, routing, security, errors and logs
- [docs/dependencies.md](docs/dependencies.md): every direct dependency and why
- [docs/deployment.md](docs/deployment.md): Node.js and Docker self-hosting
- [docs/modules/auth.md](docs/modules/auth.md): the optional auth module <!-- @module auth -->
- [docs/modules/query.md](docs/modules/query.md): the optional query module <!-- @module query -->
- [docs/modules/state.md](docs/modules/state.md): the optional state module <!-- @module state -->
- [docs/modules/uploads.md](docs/modules/uploads.md): the optional uploads module <!-- @module uploads -->
- [docs/modules/telemetry.md](docs/modules/telemetry.md): the optional telemetry module <!-- @module telemetry -->
- [docs/adr/](docs/adr/README.md): decisions specific to this repository
- [AGENTS.md](AGENTS.md): the contract for AI agents and contributors
- [SECURITY.md](SECURITY.md): reporting vulnerabilities and the security design

## License

[MIT](LICENSE)
