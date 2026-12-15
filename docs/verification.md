# Phase 2 verification record

Evidence for the Phase 2 acceptance checks (engineering-standards
`docs/phases/phase-2-nextjs-starter.md`). Template-only: initialization removes this file.

- Date: 2026-12-10. Machine: Apple M5 (arm64), macOS (Darwin 27.0.0).
- Tools: Node.js 26.15.0, npm 11.21.3, Docker 29.8.2, Playwright 1.65.2 driving the installed
  Google Chrome 158.0.8127.108 (`PLAYWRIGHT_CHANNEL=chrome`; Playwright's bundled Chromium was not
  downloaded), Gitleaks 8.30.1 and actionlint 1.7.12 (Docker images), Renovate 45.28.0 validator.
- Key packages: next 16.5.1, react 19.3.1, typescript 6.0.3, eslint 10.16.0, next-intl 4.17.2,
  tailwindcss 4.3.5, vitest 5.1.2, knip 6.55.0.

**PASS** = run on this machine and passed. **OPEN** = a recorded gate, not a failure.
**NOT RUN** = not executed; no result is claimed.

Full-profile build, Playwright and Docker ran at `88853a2`. Later commits changed only comments,
one test's sample path, initialization scripts, CI/Compose/Renovate files and documentation;
`npm run validate` was re-run at `f58f289`. The fresh minimal-profile initialization ran from
`9eef35d`; `f58f289` changed only comments and moved two documentation sentences into a `@setup`
block.

## Summary

| Milestone | Check                                                                                                                                          | Result  |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 2.1       | `npm ci` from the lockfile after deleting `node_modules`: no `--force`, no `--legacy-peer-deps`, no peer warnings                              | PASS    |
| 2.1       | `npm run lint` uses the ESLint CLI (A-NX2); `npm run validate` (full profile)                                                                  | PASS    |
| 2.2       | Invalid configuration stops the server with exit 1 and a fatal JSON line (standalone and Docker)                                               | PASS    |
| 2.2       | `process.env` restricted by ESLint; translation parity test                                                                                    | PASS    |
| 2.3       | Playwright: `/`, `/tr`, language switch, `lang`, `Accept-Language: tr` redirect                                                                | PASS    |
| 2.4       | A-NX1: `functions-config-manifest.json` lists `/_middleware` with `runtime: nodejs`; no Edge middleware                                        | PASS    |
| 2.4       | CSP contains a fresh nonce per response and no `unsafe-eval` in production (Playwright)                                                        | PASS    |
| 2.4       | Cross-origin `POST` to a Route Handler answers `403` (Vitest and Playwright)                                                                   | PASS    |
| 2.5       | Feedback form: valid, invalid and server-rejected submissions; server validation without the client                                            | PASS    |
| 2.6       | Cookie codec unit tests including tamper and wrong key                                                                                         | PASS    |
| 2.6       | Integration tests against the real stub over HTTP (refresh, concurrency, superseded, reused, invalid, sign-out)                                | PASS    |
| 2.6       | Playwright: sign-in, account, transparent refresh, concurrent tabs, sign-out, invalid credentials, revoked session, cross-origin action replay | PASS    |
| 2.7       | Behavioral tests for query, state, uploads and telemetry; span exported to a local OTLP HTTP receiver                                          | PASS    |
| 2.8       | Init unit tests: input rules, markers, residue, identity, refusals (no commit, dirty tree, untracked file, re-run)                             | PASS    |
| 2.8       | Fresh minimal initialization (all modules and Turkish removed, non-default identity): validate, build, Playwright                              | PASS    |
| 2.9       | Coverage ≥ 80% lines and branches for `src/core` and `src/features`; Playwright on both profiles                                               | PASS    |
| 2.10      | Image builds and runs non-root; `HEALTHCHECK` healthy; `/api/health` `200` with the security headers                                           | PASS    |
| 2.10      | `docker compose config`                                                                                                                        | PASS    |
| 2.10      | `docker compose up`                                                                                                                            | NOT RUN |
| 2.11      | actionlint; `renovate-config-validator --strict`                                                                                               | PASS    |
| 2.11      | Gitleaks over full history; `npm audit --omit=dev --audit-level=high`; `npm audit signatures`                                                  | PASS    |
| 2.11      | The GitHub Actions workflow on GitHub                                                                                                          | NOT RUN |
| 2.11      | Independent review                                                                                                                             | NOT RUN |
| G-NX1     | 16.5.2 covers all eight December Next.js advisories                                                                                            | CLOSED  |

## Full profile

- `npm ci`: 502 packages, 0 vulnerabilities, no warnings.
- `npm run validate` at `f58f289`: Prettier, ESLint (zero warnings), `next typegen` and `tsc`,
  Knip, Vitest 24 files and 177 tests (statements 95.77%, branches 90.63%, functions 95.55%, lines
  96.94%), script tests 46.
- `npm run build`: 12 dynamic routes, no warnings; `prepare-standalone` copied the assets.
- `npm run test:e2e`: 54 passed (27 tests × desktop and Pixel 7 projects), three consecutive runs
  without a failure before the final run. Every test fails on any console error or CSP violation;
  axe (WCAG 2.2 A/AA) ran on every page, in light and dark schemes.
- `npm audit --omit=dev --audit-level=high` and `npm audit`: 0 vulnerabilities.
  `npm audit signatures`: 508 packages with verified registry signatures, 271 with verified
  attestations. Gitleaks: no leaks in 10 commits.

## Minimal profile

From a fresh clone at `9eef35d`, `npm ci`, then
`node scripts/init-project.mjs --config .github/ci/init-minimal.json`:

- Steps 1–8 passed; step 6 ran `npm run validate` in staging and found no residue.
- `.starter-kit.json`: profile `minimal`, modules `[]`, locales `["en"]`. `site.identity.json`:
  "Açık Portal", `https://portal.acme.dev`, prefix `acme`. `package.json`: `acme-portal` 0.1.0,
  author and LICENSE holder "Acme Field Services Ltd". Setup-only files, the `init` script and
  `.github/ci` were removed.
- Runtime dependencies left: 14 core packages; no OpenTelemetry, TanStack Query, Zustand or Axios.
- `npm run validate`: 12 files, 71 tests (statements 97.71%, branches 91.51%), no script tests
  remain. `npm run build`: core routes only. Playwright: 18 passed.
- Docker image without `SITE_URL`: healthy (the identity's `siteUrl` is the production default),
  title "Açık Portal", `/tr` answers 404.
- An earlier fresh run from `88853a2` was refused at step 6 with nine residue findings (unmarked lines in
  CI, Compose, Playwright, Renovate, a core test and the architecture page); they were fixed in
  `9eef35d` before the passing run. The working tree was not changed by the refused run.

## Defects found by these checks and fixed

| Found by                       | Defect                                                                                                    | Fix                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Production build               | Node-only code reached the Edge instrumentation bundle; next-intl request config reached Route Handlers   | Split instrumentation; pure localized paths              |
| Smoke test                     | A signed-out `/account` answered `200` with a client redirect (inside `loading.tsx`)                      | `(protected)` route group without a loading boundary     |
| Smoke test                     | Server rendering touched Node.js 26's experimental `localStorage`                                         | Zustand storage reads `window.localStorage`              |
| Playwright                     | Refresh loop when the API rejects an unexpired access token                                               | Refresh route verifies, refreshes, then ends the session |
| Playwright                     | `instanceof AppError` failed across route bundles (session refresh reported "unavailable")                | Registered-symbol brand                                  |
| Playwright (CSP console check) | Theme provider used later RSC payloads' nonce; its inline style was blocked after Server Action redirects | Document nonce read from the DOM                         |
| Minimal initialization         | Lint ran before `next typegen` on a fresh checkout; constant comparison with one locale; module residue   | `lint` runs typegen; widened locale; markers             |
| Docker on loopback `HOSTNAME`  | Standalone server redirects in a loop with `HOSTNAME=127.0.0.1`                                           | Image uses `0.0.0.0`; documented (ADR-0007)              |

## Not run

- `docker compose up` (the same image and options were run with `docker run`; the Compose file
  was validated with `docker compose config`).
- Playwright's bundled Chromium, Firefox and WebKit; Linux. CI installs Chromium on Ubuntu.
- The GitHub Actions workflow on GitHub (no remote exists).
- An OpenTelemetry Collector (the exporter was verified against a local OTLP HTTP receiver).
- The independent review.

## Independent review remediation (2026-12-11)

The review of `8988f3f` identified two HIGH, three MEDIUM and three LOW findings. This checkpoint
keeps the shared API contract and its token-family revocation semantics. The supported auth
deployment uses one Node.js process. Results below supersede the historical entries for changed
behavior.

| Finding | Current evidence                                                                                                                                                                                                                                                                                      |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-2-1   | Vitest applies the original request's cookie output after logout and account switch. Playwright delivers the real refresh redirect last in Chromium and verifies the stale cookie arrived without restoring the old account.                                                                          |
| R-2-2   | A real HTTP stub and independent coordinators exercise the winner, superseded loser and post-grace reuse. One writer stores the rotated credential. The losing request cannot erase the winner's cookie. Reuse can still revoke the family at the API. Distributed single-flight remains unsupported. |
| R-2-3   | Vitest checks the final normalized redirect destination.                                                                                                                                                                                                                                              |
| R-2-4   | Vitest covers streamed overage, missing or inaccurate declared length and multiple file fields. Compose returned 413 for an oversized streamed body.                                                                                                                                                  |
| R-2-5   | Vitest covers wrong scheme and port, forged forwarded headers, and same-origin Fetch Metadata. Compose accepted the configured origin and rejected wrong-scheme and forged-origin requests.                                                                                                           |
| R-2-6   | Vitest rejects malformed and noncanonical keys, including padding and nonzero trailing bits.                                                                                                                                                                                                          |
| R-2-7   | Thirteen ESLint fixtures cover allowed entries and blocked aliased, relative, deeply nested, dynamic and type imports.                                                                                                                                                                                |
| R-2-8   | The dependency ledger records dated maintenance exceptions for the three unchanged packages.                                                                                                                                                                                                          |

- Targeted Vitest run passed 109 tests across seven files.
- Consolidated `npm run validate` passed 195 tests across 24 files, 97.66% line coverage, 91%
  branch coverage and 59 script tests, with Prettier, ESLint, type checking and Knip.
- `npm run build` passed. Production Playwright passed 58 tests across desktop and mobile in
  installed Chrome, including auth response ordering, concurrent tabs, CSP and CSRF. The test stub
  now expires tokens per test account to isolate parallel workers.
- Docker Compose built and ran the production image with a local auth stub. The web container ran
  as `node` with a read-only root and no Linux capabilities. Health, security headers, authenticated
  session lookup and upload checks passed. SIGTERM stopped it with exit 143.
- G-NX1 remains open until the announced December 15 patch is available, upgraded and fully
  verified. The lockfile and dependency versions are unchanged. Prior audit, Gitleaks, actionlint,
  Renovate and signature-verification results are historical. Hosted CI remains unverified.
- Fresh minimal initialization from `8ad233f` completed all eight steps in a disposable
  checkout, including staged validation and module residue checks. The generated project used a
  non-default identity, kept English and removed all five modules and their owned dependencies.
  The production build and all 18 desktop and mobile Playwright journeys passed. The unchanged
  minimal-profile Docker evidence above remains applicable.

## Phase 3 password contract synchronization

Reference auth contract 2.0 requires 12–128 characters for registration and new passwords.
The existing-account sign-in path retains its original validation. Targeted checks passed
on Node 26.15.0: ESLint, TypeScript, 84 Vitest auth tests and 18 Node stub tests.
The auth suite exercised the registration boundary, short existing-account sign-in input
and localized server password-policy errors.

## Phase 4 integration and quality (2026-12-11)

Node 26.15.0, Chrome, macOS arm64.

- **Against the real NestJS API** (engineering-standards `scripts/integration/auth-integration.mjs`):
  `npm run test:e2e:live` passed 6 of 6 journeys, then the journey with the mobile-registered account
  passed 1 of 1. The first run found that every visitor shared the API's per-client rate limits
  (the sixth web registration within a minute was refused). The rerun after the fix passed.
- **Fixes, each with a test that failed first:**
  - Opt-in `AUTH_FORWARD_CLIENT_ADDRESS` forwards `X-Forwarded-For` to the auth API.
  - The selector is authenticated with an HMAC.
  - Inactive credential cookies are expired by the session and refresh handlers.
  - A lagging tab gets one more refresh follow-up.
  - Initialization re-verifies HEAD and a clean tree before applying.
  - ADR-0003's status now reads superseded. See [ADR-0009](adr/0009-authenticated-selector-and-client-address.md).
- **Gates:**
  - `npm run validate`: Vitest 204 of 204 (statements 95.39%, branches 90%), Node script tests 60
    of 60, Knip clean.
  - `npm run build`, then `npm run test:e2e`: 58 of 58.
  - actionlint 1.7.12: no findings.
- **Not run:** hosted GitHub Actions. G-NX1 remains open.

### Phase 4 delta-review checks

- The live three-tab journey observed a changed credential and successful account loads. The
  stub-backed auth integration tests count refresh calls for single-flight.
- Two targeted live journeys passed against NestJS in Compose using cached images and the existing
  Next.js production build. The proxy regression varied forged forwarding headers for one
  visitor, observed `RATE_LIMITED`, and signed in a second visitor. The regression failed when
  the test edge preserved the forged header. The outage journey reported
  `unavailable` and performed a fresh sign-in after restart. The Compose path contained spaces,
  a dollar sign and shell metacharacters.
- The forwarding and stub-backed auth suites passed 40 tests. Compose rendered the Next.js
  port on `127.0.0.1` only. Production forwarding stays off by default and requires the
  [trusted-edge deployment boundary](deployment.md#forwarding-the-visitor-address-to-the-auth-api).

## Final acceptance polish

The Next.js theme bootstrap stays outside the account-keyed state boundary. Account changes
still remount account-scoped providers. Changing language loads a fresh document with its
own nonce. The development and production browser checks exercised registration, navigation,
logout, theme persistence and locale selection with console-error assertions enabled.
Development startup left the tracked AGENTS.md and CLAUDE.md unchanged.

## Hosted CI (2026-12-12)

The repository is public and GitHub Actions runs on GitHub-hosted runners. At `6c28513`, the
push run [48885245828](https://github.com/ufuktamson/nextjs-starter/actions/runs/48885245828) passed: checks with Gitleaks,
audits and every module selection; Playwright end-to-end tests of the full and minimal profiles;
the Docker image build. G-NX1 stays open: `next@latest` is still 16.5.1, and the announced
2026-12-15 security release is not yet available.

**Title wait before axe (2026-12-12).** Push run
[48953533632](https://github.com/ufuktamson/nextjs-starter/actions/runs/48953533632) failed one
desktop test of `e2e (full)`: axe reported `document-title` on `/account` right after the
sign-in redirect. After a client-side navigation, the title from the page's async
`generateMetadata` streams in after the page content the test waited for. The two scans that
follow a client-side navigation (`/account` after sign-in, `/settings` from the header) now first
assert the expected title. No rule or scan was removed. Locally with Chrome: the two tests passed
5 of 5 repetitions in both projects, and the whole suite passed (60 tests).

**Release v0.1.0 (2026-12-12).** `v0.1.0` is tagged on `ec10131`. Its push run
[48956155637](https://github.com/ufuktamson/nextjs-starter/actions/runs/48956155637) passed every
job: checks, e2e of the full and minimal profiles, and Docker. `create-tamson-app@0.1.0` from npm
resolves this tag by default. G-NX1 stays open; the Next.js security release is checked on
2026-12-15.

## December 15 candidate

Next.js and its ESLint plugin are pinned in the lockfile at 16.5.2. Production build and Playwright passed 60 desktop and mobile cases. The read-only Docker container passed health and six security header checks. The [official December release](https://nextjs.org/blog/december-2026-security-release) confirms 16.5.2 covers all eight advisories. G-NX1 closed on 2026-12-16.
