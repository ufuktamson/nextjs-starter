# ADR-0001: ESLint 10 flat config without `eslint-config-next`

- Status: Accepted (engineering-standards ADR-0015 approved by the owner on 2026-12-11)
- Date: 2026-12-10
- Scope: nextjs-starter

## Context

The approved baseline uses ESLint 10. On 2026-12-10, `eslint-config-next` 16.5.1 depended on
`eslint-plugin-react` 7.37.5 (peer `eslint` up to `^9.7`), `eslint-plugin-import` 2.32.0 (up to
`^9`) and `eslint-plugin-jsx-a11y` 6.10.2 (up to `^9`), the latest stable releases
(`npm view <package> peerDependencies`). `@next/eslint-plugin-next` 16.5.1 declares no ESLint peer
and `eslint-plugin-react-hooks` 7.1.1 accepts ESLint 10. Installing `eslint-config-next` would
require `--legacy-peer-deps`, which the dependency policy forbids.

## Decision

`eslint.config.mjs` composes `@eslint/js` recommended, `typescript-eslint` `strictTypeChecked` and
`stylisticTypeChecked` with the project service, `@next/eslint-plugin-next` `recommended` and
`core-web-vitals`, `eslint-plugin-react-hooks` recommended (including React Compiler checks) and
`eslint-config-prettier`. Repository rules add the layer boundaries and the environment-variable
rules. Lint runs through the ESLint CLI (`next lint` no longer exists) with `--max-warnings=0`,
after `next typegen` so that route types exist on a fresh checkout. Playwright runs axe on the rendered example pages.

## Alternatives considered

- ESLint 9 with `eslint-config-next`: contradicts the approved baseline.
- `--legacy-peer-deps` or `overrides`: forbidden; hides real incompatibilities.

## Consequences

Static checks from `eslint-plugin-react` (including JSX keys), `eslint-plugin-import` (including
import ordering and resolution rules) and `eslint-plugin-jsx-a11y` are absent. The direct Next.js
presets preserve Next.js-specific checks, and React Hooks rules cover hooks and compiler
constraints. TypeScript and the production build check imports, the project ESLint rule checks
layer boundaries, and axe checks rendered accessibility. These checks cover different failure
modes. Revisit the wrapper when the peer conflict is resolved.
