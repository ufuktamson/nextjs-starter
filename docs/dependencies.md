# Dependencies

One row per direct dependency. Versions are in `package.json` and `package-lock.json`. Versions
and peer compatibility were verified with `npm view` on 2026-12-10; `npm ci` installs without
`--force`, `--legacy-peer-deps` or peer warnings. Packages with install scripts are denied unless
reviewed (`allowScripts` in `package.json`).

## Runtime

| Package                                                              | Purpose                                                                                                                        |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `next` (exact)                                                       | App Router framework, standalone server; upgraded deliberately with the full validation (security releases)                    |
| `react`, `react-dom`                                                 | UI runtime (React 19.3)                                                                                                        |
| `next-intl`                                                          | Locale routing in the proxy, messages, localized navigation and formatting                                                     |
| `next-themes`                                                        | Light, dark and system themes without a flash; receives the CSP nonce                                                          |
| `radix-ui`                                                           | Accessible primitives behind the shadcn/ui components (radio group, label, progress)                                           |
| `class-variance-authority`, `clsx`, `tailwind-merge`                 | Component variants and class merging in `src/core/ui`                                                                          |
| `lucide-react`                                                       | Icons                                                                                                                          |
| `server-only`                                                        | Build error when a server module is imported from a Client Component                                                           |
| `react-hook-form`, `@hookform/resolvers`, `yup`                      | Forms validated in the browser and again on the server; environment schemas                                                    |
| `@tanstack/react-query`                                              | Live service status polling in the browser <!-- @module query -->                                                              |
| `zustand`                                                            | Client state shared across routes (tips), persisted in `localStorage` <!-- @module state -->                                   |
| `axios`                                                              | Upload progress, which `fetch` cannot report ([ADR-0006](adr/0006-axios-only-for-upload-progress.md)) <!-- @module uploads --> |
| `@opentelemetry/api`                                                 | Active span lookup for log correlation <!-- @module telemetry -->                                                              |
| `@opentelemetry/sdk-node`, `@opentelemetry/exporter-trace-otlp-http` | Tracing SDK and OTLP/HTTP exporter started from `instrumentation.ts` <!-- @module telemetry -->                                |

The auth module has no runtime dependency: it uses `node:crypto` and native `fetch`.
<!-- @module auth -->

## Maintenance exceptions

The Phase 2 remediation retains these stable releases as explicit exceptions to the 12-month
release criterion. npm adoption figures cover December 3–9, 2026. Clean installation and
production validation exercise the lockfile on Node 26, TypeScript 6.0 and React 19.

| Package                          | Latest stable release | Downloads | Compatibility and reason to retain                                                          |
| -------------------------------- | --------------------- | --------: | ------------------------------------------------------------------------------------------- |
| `next-themes@0.4.6`              | 2025-03-11            |     35.8M | React and React DOM peers include 19. The theme provider integrates the document CSP nonce. |
| `clsx@2.1.1`                     | 2024-04-23            |    186.2M | No React peer. Its shipped types and class composition are used by the starter UI.          |
| `class-variance-authority@0.7.1` | 2024-11-26            |     91.4M | No React peer. Its shipped types define variants for the shadcn/ui components.              |

Release and peer data came from `npm view`. npm publishes the weekly download counts for
[next-themes](https://api.npmjs.org/downloads/point/2026-12-03:2026-12-09/next-themes),
[clsx](https://api.npmjs.org/downloads/point/2026-12-03:2026-12-09/clsx), and
[class-variance-authority](https://api.npmjs.org/downloads/point/2026-12-03:2026-12-09/class-variance-authority).

## Development

| Package                                                                  | Purpose                                                                                               |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `typescript` (~6.0)                                                      | Type checking; stays on 6.0.x (engineering-standards ADR-0004)                                        |
| `@types/node`, `@types/react`, `@types/react-dom`                        | Types for Node.js 26 and React 19                                                                     |
| `eslint`, `@eslint/js`, `typescript-eslint`, `globals`                   | Lint with type information ([ADR-0001](adr/0001-eslint-10-flat-config-without-eslint-config-next.md)) |
| `@next/eslint-plugin-next`, `eslint-plugin-react-hooks`                  | Next.js and React rules, including React Compiler checks                                              |
| `eslint-config-prettier`, `prettier`, `prettier-plugin-tailwindcss`      | Formatting and Tailwind class order                                                                   |
| `tailwindcss`, `@tailwindcss/postcss`, `tw-animate-css`                  | Styling (Tailwind CSS 4) and shadcn/ui animations                                                     |
| `knip`                                                                   | Unused files, exports and dependencies                                                                |
| `vitest`, `@vitest/coverage-v8`, `vite`, `@vitejs/plugin-react`, `jsdom` | Unit, integration and component tests with coverage                                                   |
| `@testing-library/react`, `dom`, `user-event`, `jest-dom`                | Component tests through the accessibility tree                                                        |
| `@playwright/test`                                                       | End-to-end tests against the production build                                                         |
| `@axe-core/playwright`                                                   | WCAG 2.2 A/AA checks on every page (MPL-2.0, test-only, not distributed)                              |

## Not used, on purpose

- `eslint-config-next`: its React, import and accessibility plugins do not accept ESLint 10
  ([ADR-0001](adr/0001-eslint-10-flat-config-without-eslint-config-next.md)). Axe checks rendered pages. The ADR records the omitted static React, import and JSX accessibility checks.
- `openapi-typescript`: requires TypeScript 5; contract types are written by hand with a
  drift test (engineering-standards ADR-0013, [ADR-0005](adr/0005-hand-written-contract-types-with-a-contract-test.md)).
  <!-- @module auth -->
- An HTTP client for server code: native `fetch` (`src/core/http/server-fetch.ts`).
