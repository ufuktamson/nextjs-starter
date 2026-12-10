# ADR-0004: A dependency-free local auth stub server

- Status: Accepted
- Date: 2026-12-10
- Scope: nextjs-starter (auth module)

## Context

The auth module needs an API that implements the reference contract for development, integration
tests and Playwright, without a hosted service, a database or another repository.

## Decision

`scripts/auth-stub-server.mjs`, copied from the React Native starter's stub, implements the
contract in memory with Node.js built-ins: sign-in, registration, current user, rotation with reuse
detection and a grace window, revocation and rate limiting. `AUTH_STUB_CONTROL=true` adds
`POST /__stub/access-tokens/expire`, outside the contract, so tests can force a refresh. Vitest
starts it in-process on a random port; Playwright starts it on a dedicated port.

## Consequences

It is not a production server and is never bundled. Behavior that differs between the stub and a
real API is caught only by the contract tests on both sides.
