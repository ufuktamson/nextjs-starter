# ADR-0008 — Browser session generations

- Status: Accepted under the owner's Phase 2 remediation instruction
- Date: 2026-12-11
- Supersedes: [ADR-0003](0003-encrypted-cookie-session-with-refresh-route.md)

A single cookie written by both refresh and authentication actions cannot preserve a newer
session when the browser applies a delayed refresh response last. Checking process state before
sending a response leaves the same ordering gap.

Keep encrypted credentials in the browser, using a separate credential cookie for each
generation. Sign-in and sign-out own the active generation selector. The refresh winner can
replace only the credential for its request's generation. A stale terminal failure may only
retire the exact credential it presented. See the [auth module](../modules/auth.md) for
refresh outcomes, cookie lifetimes and deployment limits.

The supported auth deployment is one Node.js process with process-local single-flight. This
keeps the shared API contract and requires no session service. Replica-wide single-flight and
availability after the API reuse grace window would require coordination across instances.
