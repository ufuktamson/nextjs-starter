# ADR-0005: Hand-written API contract types with a contract test

- Status: Accepted (engineering-standards ADR-0013)
- Date: 2026-12-10
- Scope: nextjs-starter (auth module)

## Context

Engineering-standards ADR-0007 generates client types from OpenAPI with `openapi-typescript`.
On 2026-12-10 its latest stable release, 7.13.0, still required TypeScript 5, and the baseline is
TypeScript 6.0. ADR-0013 suspends generation until a compatible stable release exists.

## Decision

`src/features/auth/api/types.ts` mirrors `contracts/openapi.json` by hand.
`src/features/auth/contract.test.ts` reads the vendored contract and fails when an operation,
schema property, required field or error code used by the app differs from the types.

## Consequences

Changing the contract means updating the types and the test together. Generation returns when
`openapi-typescript` (or another verified generator) supports TypeScript 6.
