# Architecture

Rationale for the layering lives in engineering-standards (ADR-0005, feature-oriented
architecture); this page describes this repository.

## Directories

```text
site.identity.json       display name, public origin, cookie prefix (written by initialization)
messages/                core strings, one <locale>.json per enabled locale
src/
  proxy.ts               request ID, CSP nonce, locale routing (Next.js "proxy", Node.js runtime)
  instrumentation.ts     startup: configuration checks, optional services; request error logging
  app/                   routes and composition root
    [locale]/            root layout per locale; (main) pages share loading.tsx
    api/                 Route Handlers (health and module endpoints)
    _components/         header, footer, providers
    features.ts          registry of feature message catalogs
  features/<name>/       one folder per feature: components (server), client/, server/, messages/, index.ts
  core/                  feature-agnostic building blocks
    config/              typed environment (Yup), site identity, startup validation
    errors/              AppError, Problem Details, error reporting
    http/                server-side fetch with timeouts, request IDs and Problem Details
    i18n/                locales, next-intl routing and navigation, message loading
    logging/             JSON-line logger, redaction, request IDs
    security/            CSP, security headers, Origin checks
    ui/                  shadcn/ui components and cn()
  test/                  test helpers (Next.js request mocks, local servers, intl rendering)
e2e/                     Playwright specs and fixtures
scripts/                 Node.js scripts and lint tooling
```

## Dependency rules

`app` → `features` → `core`, enforced by the ESLint project rule for aliased and relative imports:

- `core` imports neither features nor `app`.
- Features import other features only through their `index.ts`, and never import `app`.
- The composition root can use a feature's public index, exact server entry or config.
  Nested feature internals remain private.
- `process.env` is read only in `src/core/config/` and `src/features/*/config.ts`
  (`no-restricted-properties`), as static members so that Next.js can inline `NEXT_PUBLIC_*`
  values (`no-restricted-syntax`).
- Server-only modules import `server-only`, so importing them from a Client Component fails the
  build.

## Rendering

Pages are Server Components. Client Components (`client/` folders) exist only for interaction:
forms, the theme picker and module widgets. Data that a page needs is read on the server; the
browser calls Route Handlers only for live or interactive data.

The Content Security Policy uses a fresh nonce per request, so every page renders dynamically
(`ƒ` in the build output); nothing is prerendered except static assets. This is accepted for
security (engineering-standards Phase 2 risks).

## Routing and locales

- next-intl with `localePrefix: 'as-needed'`: English, the default, has no prefix (`/settings`);
  other locales use one (`/tr/settings`). `src/proxy.ts` picks the locale from the path, the
  `NEXT_LOCALE` cookie or `Accept-Language`, and redirects `/en/...` to the unprefixed path.
- `src/app/[locale]/layout.tsx` is the root layout. The locale comes from `next/root-params`
  (`src/app/i18n-request.ts`); unknown locales are a 404 ([ADR-0002](adr/0002-locale-routing-with-root-params.md)).
- Pages live in route groups. `(main)` shares a `loading.tsx` skeleton. A page that redirects or
  answers 404 during rendering must sit outside a loading boundary, because once streaming has
  started the status is already `200`: `[locale]/[...rest]` (unknown paths) does so.
  <!-- @module auth:start -->
  `(protected)` holds pages that call `requireUser()`, so that a signed-out request gets a real
  `307` to the sign-in page.
  <!-- @module auth:end -->
- Links use `Link` and `usePathname` from `@/core/i18n`, which keep the current locale.

## Request pipeline

`src/proxy.ts` runs on the Node.js runtime for every page and API request (static files
excluded). It:

1. sets `x-request-id` (kept if the caller sent a valid one) on the request and the response;
2. creates a nonce and sets the CSP header on the request (Next.js applies the nonce to its own
   scripts) and on the response;
3. records the requested path for redirects back after sign-in; <!-- @module auth -->
4. applies next-intl routing to page requests.

Static security headers (HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`,
`X-Frame-Options`) come from `next.config.ts`.

## Security

- **CSP** (`src/core/security/csp.ts`): `default-src 'self'`; `script-src 'self' 'nonce-…'
'strict-dynamic'` (plus `'unsafe-eval'` in development only, for React's debugging);
  `style-src 'self' 'nonce-…'`; `style-src-attr 'unsafe-inline'` (style attributes from React and
  Radix; style elements still need the nonce); `img-src 'self' data: blob:`; `object-src 'none'`;
  `base-uri 'self'`; `form-action 'self'`; `frame-ancestors 'none'`.
- The nonce belongs to the document: the theme provider reads it from the document's scripts,
  because later RSC payloads carry the nonce of their own request.
- **Origin checks:** state-changing Route Handlers call `isSameOriginRequest`; Server Actions are
  checked by Next.js. The Route Handler check compares the full configured public origin. Playwright replays a Server Action and a Route Handler request from another
  origin and expects a rejection.
- **Configuration:** `instrumentation.ts` validates every configuration schema at startup and
  exits with a fatal log line when one fails.

<!-- @module auth:start -->

Sign-in and sign-out own the active browser session generation. Refresh writes only that
request's generation-specific encrypted credential, so a delayed response cannot restore a
previous account. Auth deployments use one Node.js process. Details are in the
[auth module](modules/auth.md).
<!-- @module auth:end -->

## Configuration

- `src/core/config/env.server.ts`: `NODE_ENV`, `LOG_LEVEL`, `SITE_URL`, read lazily (never at
  build time) and validated with Yup. `src/core/config/env.client.ts`: `NEXT_PUBLIC_APP_ENV`.
- Modules own their variables in `src/features/<name>/config.ts` or `src/core/<name>/config.ts`
  and register the check in `src/instrumentation-node.ts`.
- `site.identity.json` is identity, not configuration: display name, the public origin used as
  the production default of `SITE_URL` (unless it is a reserved example domain), and the prefix of
  cookie and storage names.

## Errors and logging

- `AppError` is the one error type features handle. It carries a stable `code`, the HTTP
  `status` (0 without a response) and the request ID. `isAppError` recognizes errors from any
  route bundle (a registered symbol, not `instanceof`).
- Route Handlers answer errors as Problem Details (`application/problem+json`); 5xx bodies are
  reduced to `INTERNAL_ERROR` and the cause is logged.
- `getLogger()` writes one JSON line per event to stdout with level, time, message, bindings and
  the request ID. Values under the keys `authorization`, `cookie`, `set-cookie`, `password`,
  `accessToken`, `refreshToken`, `token` and `secret` (case, `-` and `_` ignored) are redacted
  centrally, at any depth; give new sensitive fields one of these names or extend the list. Log lines carry `traceId` and `spanId` when a span is active. <!-- @module telemetry -->
- `error.tsx` and `global-error.tsx` show a localized message with the error digest;
  `onRequestError` in `instrumentation.ts` logs the server side.

## Forms and Server Actions

The feedback form validates with React Hook Form and Yup in the browser, then calls a Server
Action that validates the same schema again and returns field errors in the shape the form uses.
The action logs that a message arrived, never its content.

## Composition and optional modules

Optional modules are registered on lines tagged `@module <name>` in the composition roots:
`src/app/features.ts` (messages), `src/app/[locale]/layout.tsx` (header actions, wrappers),
`src/app/_components/providers.tsx` (client providers), `src/app/[locale]/(main)/page.tsx` (home
sections), `src/instrumentation-node.ts` (configuration checks, services) and `src/proxy.ts`.

<!-- @setup:start -->

`starter.modules.json` lists each module's paths, packages, scripts and environment variables.
Removing a module at initialization deletes those and the tagged lines; the build and tests then
prove nothing else depended on it.

<!-- @setup:end -->

## Tests

| Layer                          | Tool                                    | Where                   |
| ------------------------------ | --------------------------------------- | ----------------------- |
| Server code, Route Handlers    | Vitest, `node` project                  | `src/**/*.test.ts`      |
| Client Components              | Vitest, `dom` project (jsdom), RTL      | `src/**/*.test.tsx`     |
| Routes, composition, a11y, CSP | Playwright against the production build | `e2e/*.spec.ts`         |
| Scripts                        | `node:test`                             | `scripts/**/*.test.mjs` |

Coverage thresholds: 80% of lines and branches in `src/core` and `src/features`. Generated
shadcn/ui components, async Server Components and route files are covered by Playwright instead.
Every Playwright test fails on a browser console error, which includes CSP violations.
