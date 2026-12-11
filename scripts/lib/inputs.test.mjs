import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  deriveInputs,
  toCookiePrefix,
  toPackageName,
  validateCookiePrefix,
  validateDisplayName,
  validateInputs,
  validateLocales,
  validatePackageName,
  validateSiteUrl,
} from './inputs.mjs';

const VALID = {
  packageName: 'acme-web',
  displayName: 'Açık Web',
  description: 'Customer portal for Acme.',
  copyrightHolder: 'Acme Ltd',
  siteUrl: 'https://www.acme.dev',
  locales: ['en', 'tr'],
  cookiePrefix: 'acme',
  modules: ['auth'],
};

describe('validateInputs', () => {
  it('accepts a complete, valid input', () => {
    assert.deepEqual(validateInputs(VALID), { problems: [], warnings: [] });
  });

  it('reports every problem at once', () => {
    const { problems } = validateInputs({ modules: 'auth' });
    assert.equal(problems.length, 8);
  });

  it('warns about plain http', () => {
    const { warnings } = validateInputs({ ...VALID, siteUrl: 'http://intranet.acme.dev' });
    assert.match(warnings.join(), /https/);
  });
});

describe('field rules', () => {
  it('packageName: lowercase kebab-case npm name', () => {
    assert.deepEqual(validatePackageName('acme-web-2'), []);
    for (const bad of ['Acme', 'acme_web', '-acme', 'acme--web', '', 'a'.repeat(215)]) {
      assert.equal(validatePackageName(bad).length, 1, bad);
    }
  });

  it('displayName: 1-30 characters, Unicode, no control characters or outer spaces', () => {
    assert.deepEqual(validateDisplayName('Çay Bahçesi'), []);
    assert.equal(validateDisplayName('').length, 1);
    assert.equal(validateDisplayName('x'.repeat(31)).length, 1);
    assert.equal(validateDisplayName('a\u0007b').length, 1);
    assert.equal(validateDisplayName(' padded').length, 1);
  });

  it('siteUrl: an http(s) origin; placeholders allowed', () => {
    assert.deepEqual(validateSiteUrl('https://example.com'), []);
    assert.deepEqual(validateSiteUrl('https://www.acme.dev:8443'), []);
    for (const bad of [
      'acme.dev',
      'ftp://acme.dev',
      'https://acme.dev/',
      'https://acme.dev/app',
      'https://acme.dev?x=1',
      'https://user:pw@acme.dev',
      '',
    ]) {
      assert.notDeepEqual(validateSiteUrl(bad), [], bad);
    }
  });

  it('locales: English required, only shipped locales, no repeats', () => {
    assert.deepEqual(validateLocales(['en']), []);
    assert.deepEqual(validateLocales(['en', 'tr']), []);
    assert.match(validateLocales(['tr']).join(), /must include "en"/);
    assert.match(validateLocales(['en', 'de']).join(), /"de" is not supported/);
    assert.match(validateLocales(['en', 'en']).join(), /repeat/);
    assert.equal(validateLocales([]).length, 1);
    assert.equal(validateLocales('en').length, 1);
  });

  it('cookiePrefix: 2-32 characters valid in a cookie name', () => {
    assert.deepEqual(validateCookiePrefix('acme-web'), []);
    for (const bad of ['a', 'Acme', '1acme', 'acme_web', 'acme-', 'ac me', 'a'.repeat(33)]) {
      assert.equal(validateCookiePrefix(bad).length, 1, bad);
    }
  });
});

describe('derived defaults', () => {
  it('derives a valid package name and cookie prefix from any site name', () => {
    for (const [name, pkg, prefix] of [
      ['Açık Portal', 'acik-portal', 'acik-portal'],
      ['123 Go', '123-go', 'go'],
      ['X', 'x', 'app'],
    ]) {
      assert.equal(toPackageName(name), pkg);
      assert.equal(toCookiePrefix(pkg), prefix);
      assert.deepEqual(validatePackageName(pkg), []);
      assert.deepEqual(validateCookiePrefix(prefix), []);
    }
  });

  it('fills only what a config file leaves out', () => {
    assert.deepEqual(deriveInputs({ displayName: 'Acme Portal' }), {
      displayName: 'Acme Portal',
      packageName: 'acme-portal',
      cookiePrefix: 'acme-portal',
      locales: ['en', 'tr'],
    });
    const explicit = {
      displayName: 'Acme Portal',
      packageName: 'portal',
      cookiePrefix: 'acme',
      locales: ['en'],
    };
    assert.deepEqual(deriveInputs(explicit), explicit);
  });
});
