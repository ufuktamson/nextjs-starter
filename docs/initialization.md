# Initialization

How `npm run init` turns this starter into a project. Template-only: initialization removes this
page. The lifecycle is engineering-standards' project initialization (stage, verify, apply).

## Inputs

| Input             | Rule                                                                                           | Effect                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `displayName`     | 1–30 characters, Unicode allowed, no control characters or leading/trailing spaces             | Header, titles, footer, README title (`site.identity.json`)                           |
| `packageName`     | Lowercase kebab-case npm name, at most 214 characters                                          | `package.json` `name`, default `OTEL_SERVICE_NAME`                                    |
| `description`     | One sentence                                                                                   | README, `package.json`                                                                |
| `copyrightHolder` | Free text                                                                                      | `LICENSE`, `package.json` `author`                                                    |
| `siteUrl`         | Absolute `https` (or `http`) origin without path, query or trailing slash; placeholder allowed | Production default of `SITE_URL`; a reserved example domain keeps `SITE_URL` required |
| `locales`         | `["en"]` or `["en", "tr"]`; English is required                                                | Enabled locales; removing Turkish deletes its catalogs and tagged lines               |
| `cookiePrefix`    | 2–32 characters: a lowercase letter, then `a-z`, `0-9` and single hyphens                      | `__Host-<prefix>-session` cookie, `<prefix>-tips` storage key                         |
| `modules`         | Keys of `starter.modules.json`                                                                 | Optional modules to keep                                                              |

## Steps

1. **Validate** inputs, Node.js 26.15+, `git` and `npm`; print the plan.
2. **Safety:** a Git repository with a commit, a clean tree including untracked files, and no
   `.starter-kit.json`. Otherwise nothing is changed.
3. **Stage** a copy of `HEAD` in the OS temporary directory: delete template-only files, removed
   modules' paths and removed locales' `messages/<code>.json`; apply `@module` and `@locale`
   markers; write `site.identity.json`, `package.json` metadata, `LICENSE` and the README title.
4. **Dependencies:** `npm install`, then `npm ci` to prove the lockfile.
5. **Format** the staged sources (route types are generated in step 6).
6. **Verify:** `npm run validate` in staging; the identity file and enabled locales match the
   inputs; no residue of removed modules, removed locales or the starter identity.
7. **Apply** the staged files to the working tree, `npm ci`, and write `.starter-kit.json`.
8. **Clean up** setup-only files (`scripts/init-project*`, `scripts/lib`, `starter.modules.json`,
   `.github/ci`, the `init` script, `@setup` blocks), then run lint and typecheck.

A failure in steps 1–6 leaves the working tree untouched. After a failure in step 7 the script
prints the Git commands that restore `HEAD`; it never runs them itself. A second run is refused.

## Profiles

- **Full:** all modules and both locales.
- **Minimal:** no optional module and English only. CI initializes it from
  `.github/ci/init-minimal.json` (non-default identity) and runs the build and Playwright on it.

## Markers

- `// @module auth` (or `{/* @module auth */}`, `# @module auth`, `<!-- @module auth -->`) at the
  end of a line: the line belongs to the module.
- `@module auth:start` and `@module auth:end` lines enclose a block.
- `@locale tr` works the same way for locale-specific lines.
- `@setup:start` and `@setup:end` enclose starter-only text, removed in step 8.
