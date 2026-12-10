import identity from '../../../site.identity.json';

/** Project identity written by `npm run init` (site.identity.json). Not configuration. */
export const site = {
  displayName: identity.displayName,
  /** Session and preference cookies are named `__Host-<prefix>-<name>`. */
  cookiePrefix: identity.cookiePrefix,
} as const;
