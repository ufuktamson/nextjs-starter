# State module (optional)

Zustand for client state that several routes share and that is not server data.

- Example: `src/features/tips/store.ts` keeps the tips dismissed on Home. Settings can show them
  again. The state is persisted in `localStorage` under `<cookiePrefix>-tips`.
- Hydration is manual (`skipHydration`): the server and the first client render show the default
  state, and the stored state is applied after hydration, so there is no hydration mismatch.
- On the server, no storage is used (Node.js 26's experimental `localStorage` is never touched).

Tests: store, banner and restore button in Vitest; persistence across reloads and pages in
Playwright.

Removing it deletes `src/features/tips`, `zustand` and the tagged lines on the home and settings
pages and in `features.ts`.
