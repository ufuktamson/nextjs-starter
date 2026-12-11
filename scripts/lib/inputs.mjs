// Initialization input rules (engineering-standards: project-initialization.md, "Common inputs"
// and "Next.js and NestJS"). Node.js built-ins only.

/** Locales this starter ships messages for. English is the default and cannot be removed. */
export const SUPPORTED_LOCALES = ['en', 'tr'];
export const DEFAULT_LOCALE = 'en';

const PACKAGE_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// Lowercase letters, digits and single hyphens: valid in a cookie name and in a storage key.
const COOKIE_PREFIX = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

export function validatePackageName(value) {
  if (typeof value !== 'string' || !PACKAGE_NAME.test(value) || value.length > 214) {
    return ['packageName must be a lowercase kebab-case npm name, at most 214 characters'];
  }
  return [];
}

export function validateDisplayName(value) {
  if (typeof value !== 'string' || value.length === 0) return ['displayName is required'];
  const problems = [];
  if ([...value].length > 30) problems.push('displayName must be at most 30 characters');
  if (CONTROL.test(value)) problems.push('displayName must not contain control characters');
  if (value.trim() !== value) problems.push('displayName must not start or end with spaces');
  return problems;
}

/**
 * The public origin: an absolute http(s) URL without credentials, path, query or fragment. A
 * placeholder on a reserved domain (https://example.com) is allowed; production then requires
 * SITE_URL.
 */
export function validateSiteUrl(value) {
  if (typeof value !== 'string' || value === '') return ['siteUrl is required'];
  let url;
  try {
    url = new URL(value);
  } catch {
    return ['siteUrl must be an absolute URL such as https://www.example.com'];
  }
  const problems = [];
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    problems.push('siteUrl must use https (or http for local placeholders)');
  }
  if (url.username || url.password) problems.push('siteUrl must not contain credentials');
  if (url.pathname !== '/' || url.search || url.hash || value.endsWith('/')) {
    problems.push('siteUrl must be an origin only, without a trailing slash, path or query');
  }
  return problems;
}

export function validateLocales(value) {
  if (!Array.isArray(value) || value.length === 0) {
    return [`locales must be a non-empty list from [${SUPPORTED_LOCALES.join(', ')}]`];
  }
  const problems = [];
  for (const locale of value) {
    if (!SUPPORTED_LOCALES.includes(locale)) {
      problems.push(
        `locale "${locale}" is not supported (available: ${SUPPORTED_LOCALES.join(', ')})`,
      );
    }
  }
  if (!value.includes(DEFAULT_LOCALE)) problems.push(`locales must include "${DEFAULT_LOCALE}"`);
  if (new Set(value).size !== value.length) problems.push('locales must not repeat a locale');
  return problems;
}

export function validateCookiePrefix(value) {
  if (
    typeof value !== 'string' ||
    !COOKIE_PREFIX.test(value) ||
    value.length < 2 ||
    value.length > 32
  ) {
    return [
      'cookiePrefix must be 2-32 characters: a lowercase letter, then a-z, 0-9 and single hyphens',
    ];
  }
  return [];
}

/** Validates every init input. Returns { problems, warnings }. */
export function validateInputs(inputs) {
  const problems = [
    ...validatePackageName(inputs.packageName),
    ...validateDisplayName(inputs.displayName),
    ...validateSiteUrl(inputs.siteUrl),
    ...validateLocales(inputs.locales),
    ...validateCookiePrefix(inputs.cookiePrefix),
  ];
  if (typeof inputs.description !== 'string' || inputs.description.trim() === '') {
    problems.push('description is required (one sentence)');
  }
  if (typeof inputs.copyrightHolder !== 'string' || inputs.copyrightHolder.trim() === '') {
    problems.push('copyrightHolder is required');
  }
  if (!Array.isArray(inputs.modules)) problems.push('modules must be a list (possibly empty)');
  const warnings = [];
  if (typeof inputs.siteUrl === 'string' && inputs.siteUrl.startsWith('http:')) {
    warnings.push('siteUrl uses http; production sites should use https');
  }
  return { problems, warnings };
}

// --- Derived defaults (the interactive suggestions and the defaults of --config files) ---------

const FOLD = {
  ı: 'i',
  İ: 'I',
  ß: 'ss',
  æ: 'ae',
  Æ: 'AE',
  ø: 'o',
  Ø: 'O',
  đ: 'd',
  Đ: 'D',
  ł: 'l',
  Ł: 'L',
};

/** Latin letters without accents ("Açık Portal" becomes "Acik Portal"), for identifiers. */
export function asciiFold(value) {
  return value
    .replace(/[ıİßæÆøØđĐłŁ]/g, (letter) => FOLD[letter])
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '');
}

/** "Açık Portal" becomes "acik-portal"; empty when nothing usable remains. */
export function toPackageName(displayName) {
  return asciiFold(displayName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 214)
    .replace(/-+$/, '');
}

/** "acik-portal" stays "acik-portal": starts with a letter, at most 32 characters. */
export function toCookiePrefix(packageName) {
  const prefix = packageName
    .replace(/^[^a-z]+/, '')
    .slice(0, 32)
    .replace(/-+$/, '');
  return prefix.length >= 2 ? prefix : 'app';
}

/**
 * Fills inputs that can be derived and were not given: packageName from displayName,
 * cookiePrefix from packageName, and every supported locale (the interactive default). Given
 * values always win, so existing config files keep their meaning.
 */
export function deriveInputs(inputs) {
  const derived = { ...inputs };
  if (derived.packageName === undefined && typeof derived.displayName === 'string') {
    const packageName = toPackageName(derived.displayName);
    if (packageName) derived.packageName = packageName;
  }
  if (derived.cookiePrefix === undefined && typeof derived.packageName === 'string') {
    derived.cookiePrefix = toCookiePrefix(derived.packageName);
  }
  derived.locales ??= [...SUPPORTED_LOCALES];
  return derived;
}
