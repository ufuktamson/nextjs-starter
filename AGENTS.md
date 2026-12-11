# AGENTS.md — Next.js app

Primary contract for AI agents and humans in this repository. `CLAUDE.md` imports it.

- **Purpose:** a self-hosted Next.js 16 App Router app (React 19, TypeScript 6.0, Node.js 26) with server-first pages, locale routing, themes, typed configuration, strict security headers and a Docker image. Based on Tamson Starter Kits' `nextjs-starter`.
- **Follows:** engineering-standards `2026-12-baseline` (rationale only; not needed to build or run).
- **Architecture:** [docs/architecture.md](docs/architecture.md). **Decisions:** [docs/adr/](docs/adr/README.md). **Deployment:** [docs/deployment.md](docs/deployment.md).

## Read first

`AGENTS.md` → `README.md` → `docs/architecture.md` → `package.json` scripts → the feature you change and its tests. Never scan `node_modules/`, `.next/`, `coverage/`, `playwright-report/` or `test-results/`.

## Commands

| Command                       | Verifies                                                                          | Requires                                  |
| ----------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------- |
| `npm ci`                      | Clean install from the lockfile                                                   | Node 26.15+ (`.nvmrc`), npm 11            |
| `npm run validate`            | Format, lint (zero warnings), typecheck, Knip, Vitest with coverage, script tests | Nothing else                              |
| `npm run dev`                 | Development server on http://localhost:3000                                       | Nothing else                              |
| `npm run build` / `npm start` | Standalone production build / production server                                   | Production variables (`.env.example`)     |
| `npm run test:e2e`            | Playwright journeys and axe checks against the production build                   | `npm run build` first; Chromium or Chrome |
| `docker compose up --build`   | Production image on http://localhost:3000                                         | Docker                                    |
| `npm run auth:stub`           | Local auth API on port 4010 <!-- @module auth -->                                 | Nothing else                              |
| `npm run test:e2e:live`       | Auth journeys against a real API <!-- @module auth -->                            | `npm run build`, `LIVE_API_URL`           |

<!-- @setup:start -->

Starter only (removed by `npm run init`): `npm run init` initializes a project on a clean, committed tree. Lines tagged `@module <name>` or `@locale <code>` and `@setup` blocks are processed by initialization.

<!-- @setup:end -->

## Architecture rules

- `src/app` (routes, composition root) → `src/features/*` → `src/core`. `core` never imports features or app; features never import `app`; features import each other only through their `index.ts`. The ESLint project rule checks relative and aliased imports.
- Server Components by default. Add `'use client'` only for interaction, browser APIs or client state, as low in the tree as possible. Server-only modules import `server-only`.
- `process.env` is read only in `src/core/config/` and `src/features/*/config.ts` (and the literal `NEXT_RUNTIME` checks in `src/instrumentation.ts`), validated with Yup. `NEXT_PUBLIC_*` values are public and inlined at build time: static member access only.
- Navigation uses `Link` and `usePathname` from `@/core/i18n`, never `next/link` directly, so locales are preserved.
- Every user-visible string goes through next-intl with keys in `messages/` and each feature's `messages/` for every locale (a test checks parity).
- Errors cross boundaries as `AppError`; HTTP errors are Problem Details. Log with `getLogger()` (JSON lines, central redaction); never log secrets, tokens, message bodies or full request bodies.
- State-changing Route Handlers check `Origin` (`isSameOriginRequest`); Server Actions rely on Next.js's Origin check. Never weaken the CSP (`src/core/security/csp.ts`); inline scripts and styles need the request nonce.
- Optional modules (recorded in `.starter-kit.json` in generated projects) stay self-contained: code, packages, environment variables, docs and tests. Register them in `src/app/features.ts` and composition roots on lines tagged `@module <name>`.

## Tests

Cover the success and main failure paths; bug fixes get a failing-first test. Vitest runs server code in Node and Client Components in jsdom with React Testing Library; Playwright covers routes, composition roots and accessibility (axe, WCAG 2.2 AA) against the production build and fails on any console error or CSP violation. Mock only at boundaries (Next.js request APIs through `src/test/next-request.ts`, the network through local servers). No snapshot-only tests, no assertions on mocks you configured yourself, no committed `.only`, no `.skip` without an issue link. Coverage thresholds (80% lines and branches) are not lowered. Report the commands you ran and their real results.

## Dependencies

Prefer the platform (native `fetch`, Web APIs), Next.js and existing packages. Never `--force` or `--legacy-peer-deps`; stable releases only. Record each direct dependency in `docs/dependencies.md`. Packages with install scripts must be reviewed and listed in `package.json` `allowScripts`.

## Boundaries

- Never read or print `.env*` files (except `.env.example`), keys, certificates or tokens. Never commit secrets. `NEXT_PUBLIC_` values are public.
- Local checkpoint commits only when the task asks for them. Never push, tag, publish, create remotes, install global tools or run destructive Git commands.
- Stop and ask before: changing an accepted ADR; adding a runtime dependency or credentialed service; touching authentication, session cookies, cryptography, the CSP or other security headers; weakening any test, lint rule, type check or threshold; retrying a gate that failed twice.

## Definition of Done

`npm run validate` passes; for routing, rendering or security changes, `npm run build` and `npm run test:e2e` pass; tests, docs (`docs/architecture.md`, `docs/dependencies.md`, module docs, `.env.example`, ADRs) are updated in the same change; the commit message is a Conventional Commit; evidence is reported.
