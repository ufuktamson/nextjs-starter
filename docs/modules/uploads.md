# Uploads module (optional)

A file upload with a progress bar and cancel, to a Route Handler that checks and hashes the file.
Nothing is stored.

- Client: `src/features/uploads/client`. Axios reports upload progress, which native `fetch`
  cannot ([ADR-0006](../adr/0006-axios-only-for-upload-progress.md)); it is used only here.
- Server: `POST /api/uploads` (`src/features/uploads/server/handle-upload.ts`):
  1. compares the complete browser Origin with the public `SITE_URL` origin (`403` on mismatch);
  2. caps streamed bytes before parsing, including when `Content-Length` is absent or inaccurate.
     It caps the file again after parsing (`413`) and rejects multiple file fields (`422`).
     Requests with a non-multipart content type get `415`;
  3. accepts PNG, JPEG, WebP, PDF and plain text up to 2 MB, and checks that the content matches
     the declared type by its signature (`415` otherwise);
  4. answers the name, size, type and SHA-256.
- Limits are shared by the form and the handler (`src/features/uploads/limits.ts`).

To store files, add storage behind the handler (object storage or disk outside the app), keep the
checks, and scan files if users can download each other's uploads.

Tests: client, form and handler in Vitest (origin, size, type, signature, progress, cancel);
upload, rejection and cross-origin request in Playwright.

Removing it deletes `src/features/uploads`, the uploads page and `/api/uploads`, `axios` and the
tagged lines in the header and `features.ts`.
