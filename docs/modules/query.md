# Query module (optional)

TanStack Query for data that the browser must keep fresh, which a Server Component cannot do.

- `src/core/query/query-provider.tsx`: one `QueryClient` per browser session (inside the account
  boundary when the auth module is present, so the cache is per account). Defaults: 30-second
  stale time, refetch on focus, retries only for network errors and 5xx, never for mutations.
- `src/core/query/fetch-json.ts`: `fetch` for the app's own Route Handlers; failures become
  `AppError` (Problem Details, network errors, timeouts, invalid JSON).
- Example: `src/features/status` shows the server's health and uptime on Home, polling
  `/api/health` every 30 seconds, with a "Check now" button and an accessible live status.

Tests: provider and fetch helper in Vitest; the widget's online, unreachable and refresh states in
Vitest and Playwright.

Removing it deletes `src/core/query`, `src/features/status`, `@tanstack/react-query` and the tagged
lines in `providers.tsx`, the home page and `features.ts`.
