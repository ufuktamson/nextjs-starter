import identity from '../../../site.identity.json';

/** Project identity (site.identity.json), set when the project is initialized. Not configuration. */
export const site = {
  displayName: identity.displayName,
  /**
   * The public origin, used as the production default of SITE_URL. A reserved example domain
   * (the template's `https://example.com`) is a placeholder: production then requires SITE_URL.
   */
  siteUrl: identity.siteUrl,
  /** Session and preference cookies are named `__Host-<prefix>-<name>`. */
  cookiePrefix: identity.cookiePrefix,
} as const;

const RESERVED_HOSTS = ['example.com', 'example.net', 'example.org', 'localhost'];
const RESERVED_SUFFIXES = ['.example', '.invalid', '.test', '.localhost'];

/** True for URLs on names reserved for documentation and testing (RFC 2606, RFC 6761). */
export function isPlaceholderUrl(value: string): boolean {
  let host: string;
  try {
    host = new URL(value).hostname.toLowerCase();
  } catch {
    return true;
  }
  return (
    RESERVED_HOSTS.some((name) => host === name || host.endsWith(`.${name}`)) ||
    RESERVED_SUFFIXES.some((suffix) => host.endsWith(suffix))
  );
}
