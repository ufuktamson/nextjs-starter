# ADR-0006: Axios only for upload progress

- Status: Accepted
- Date: 2026-12-10
- Scope: nextjs-starter (uploads module)

## Context

The blueprint uses native `fetch` and adds Axios "only for a documented need". `fetch` in
browsers cannot report upload progress: streaming request bodies are not supported for this use
across browsers, and `fetch` has no progress events.

## Decision

The uploads module uses Axios (XMLHttpRequest underneath) for `onUploadProgress` and cancellation,
in `src/features/uploads/client/upload-client.ts` only. Errors become `AppError`. Server code and
every other browser call keep using `fetch`.

## Consequences

One extra runtime package, removed with the uploads module. If browsers gain upload progress for
`fetch`, replace it.
