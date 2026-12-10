# ADR-0002: Locale routing with an unprefixed default and `next/root-params`

- Status: Accepted
- Date: 2026-12-10
- Scope: nextjs-starter

## Context

The default locale should have clean addresses (`/settings`) and other locales a prefix
(`/tr/settings`). next-intl 4.17 deprecates `setRequestLocale` and reading the locale from
`requestLocale` in favor of Next.js 16 root parameters (`next/root-params`).

## Decision

- next-intl routing with `localePrefix: 'as-needed'`, applied in `src/proxy.ts`. `/en/...`
  redirects to the unprefixed address.
- `src/app/[locale]/layout.tsx` is the root layout, so `locale` is a root parameter;
  `src/app/i18n-request.ts` reads it with `next/root-params` and answers 404 for unknown locales.
- Route Handlers and Server Actions build localized paths with a pure helper instead of next-intl's
  navigation APIs, which need the request configuration and the App Directory context.
- `npm run typecheck` and `npm run lint` run `next typegen` first, because root parameter types are
  generated.

## Consequences

Every page is rendered per locale on demand (the CSP nonce makes them dynamic anyway). Adding a
locale means adding it to `src/core/i18n/locales.ts` and a `messages/<code>.json` per catalog; the
parity test lists missing keys.
