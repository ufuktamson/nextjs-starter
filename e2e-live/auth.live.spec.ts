// @module auth (the whole file belongs to the optional auth module)
// Journeys against a real API that implements contracts/openapi.json (for example the NestJS
// starter), not the stub. Run with `npm run test:e2e:live`; see docs/modules/auth.md.
import { execFileSync } from 'node:child_process';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { BrowserContext, Page } from '@playwright/test';

import en from '../src/features/auth/messages/en.json' with { type: 'json' };
import tr from '../src/features/auth/messages/tr.json' with { type: 'json' }; // @locale tr
import identity from '../site.identity.json' with { type: 'json' };
import { expect, test, uniqueEmail } from '../e2e/fixtures';

const t = en.Auth;
// Initialization drops the Turkish entries with the locale (@locale markers).
const locales = {
  en: { prefix: '', messages: en.Auth },
  tr: { prefix: '/tr', messages: tr.Auth }, // @locale tr
};
const COOKIE = `__Host-${identity.cookiePrefix}-session`;
const PASSWORD = 'violet anchor maple orbit';
const ttlSeconds = Number(process.env.LIVE_ACCESS_TOKEN_TTL_SECONDS ?? 0);
const shared = {
  email: process.env.LIVE_SHARED_EMAIL ?? '',
  password: process.env.LIVE_SHARED_PASSWORD ?? '',
  displayName: process.env.LIVE_SHARED_DISPLAY_NAME ?? 'Shared Account',
};
const mobile = {
  email: process.env.LIVE_MOBILE_EMAIL ?? '',
  password: process.env.LIVE_MOBILE_PASSWORD ?? '',
};

let addressCounter = 0;
/**
 * Every test is a separate client address, as a trusted proxy in front of the app would report
 * it. The app forwards it to the API, whose rate limits are per client.
 */
test.beforeEach(async ({ context }) => {
  addressCounter += 1;
  await context.setExtraHTTPHeaders({
    'x-forwarded-for': `198.51.100.${String((addressCounter % 250) + 1)}`,
  });
});

async function signIn(page: Page, credentials: { email: string; password: string }, origin = '') {
  await page.goto(`${origin}/sign-in?returnTo=%2Faccount`);
  await page.getByLabel(t.signIn.email).fill(credentials.email);
  await page.getByLabel(t.signIn.password).fill(credentials.password);
  await page.getByRole('button', { name: t.signIn.submit }).click();
}

async function register(
  page: Page,
  account: { email: string; password: string; displayName: string },
  locale: keyof typeof locales = 'en',
) {
  const { prefix, messages } = locales[locale];
  await page.goto(`${prefix}/register?returnTo=%2Faccount`);
  await page.getByLabel(messages.register.displayName).fill(account.displayName);
  await page.getByLabel(messages.register.email).fill(account.email);
  await page.getByLabel(messages.register.password).fill(account.password);
  await page.getByRole('button', { name: messages.register.submit }).click();
}

async function credentialCookie(context: BrowserContext) {
  const jar = await context.cookies();
  const selector = jar.find((cookie) => cookie.name === COOKIE);
  // The selector is `<generation>.<MAC>`; the credential cookie is named after the generation.
  const generation = selector?.value.split('.')[0] ?? '';
  return jar.find((cookie) => cookie.name === `${COOKIE}-${generation}`);
}

async function expectAccount(page: Page, email: string) {
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.account.title);
  await expect(page.getByText(email)).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

test('@web-first registers the shared account with server-side policy errors in each locale', async ({
  page,
}) => {
  test.skip(shared.email === '', 'LIVE_SHARED_EMAIL is not set');
  // 12 characters pass the client rule; the API rejects them as a common password.
  await register(page, { ...shared, password: 'password1234' });
  await expect(page.getByText(t.errors.passwordCommon)).toBeVisible();
  // @locale tr:start
  await register(page, { ...shared, password: 'password1234' }, 'tr');
  await expect(page.getByText(tr.Auth.errors.passwordCommon)).toBeVisible();
  // Visiting /tr stored the locale preference; unprefixed paths would redirect to Turkish.
  await page.context().clearCookies();
  // @locale tr:end

  await register(page, shared);
  await expectAccount(page, shared.email);
  await expect(page.getByText(shared.displayName)).toBeVisible();

  // The same email again: the API answers 409 EMAIL_TAKEN.
  await page.context().clearCookies();
  await register(page, shared);
  await expect(page.getByText(t.errors.emailTaken)).toBeVisible();
});

test('signs out and protects the account page', async ({ page }) => {
  const email = uniqueEmail('live-signout');
  await register(page, { email, password: PASSWORD, displayName: 'Sign Out' });
  await expectAccount(page, email);
  await page.getByRole('button', { name: t.account.signOut }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/account');
  await expect(page).toHaveURL('/sign-in?returnTo=%2Faccount');
  // @locale tr:start

  await page.goto('/tr/sign-in');
  await page.getByLabel(tr.Auth.signIn.email).fill(email);
  await page.getByLabel(tr.Auth.signIn.password).fill('not the password at all');
  await page.getByRole('button', { name: tr.Auth.signIn.submit }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: tr.Auth.errors.invalidCredentials }),
  ).toBeVisible();
  // @locale tr:end
});

test('switches accounts in one browser and keeps parallel browsers isolated', async ({
  page,
  browser,
}) => {
  const first = uniqueEmail('live-first');
  const second = uniqueEmail('live-second');
  await register(page, { email: first, password: PASSWORD, displayName: 'First' });
  await expectAccount(page, first);

  const other = await browser.newContext({
    extraHTTPHeaders: { 'x-forwarded-for': '198.51.100.251' },
  });
  const otherPage = await other.newPage();
  await register(otherPage, { email: second, password: PASSWORD, displayName: 'Second' });
  await expectAccount(otherPage, second);
  await page.reload();
  await expectAccount(page, first);
  await expect(page.getByText(second)).toHaveCount(0);

  // Signing in as the second account replaces the first in this browser.
  await signIn(page, { email: second, password: PASSWORD });
  await expectAccount(page, second);
  await expect(page.getByText(first)).toHaveCount(0);
  await other.close();
});

test('refreshes after the real access token expires across several tabs', async ({
  page,
  context,
}) => {
  test.skip(ttlSeconds === 0, 'LIVE_ACCESS_TOKEN_TTL_SECONDS is not set');
  test.setTimeout((ttlSeconds + 60) * 1000);
  const email = uniqueEmail('live-expiry');
  await register(page, { email, password: PASSWORD, displayName: 'Expiry' });
  await expectAccount(page, email);
  const before = await credentialCookie(context);

  // The app treats tokens as expired 10 seconds early; wait until the API's token has expired.
  await page.waitForTimeout((ttlSeconds + 2) * 1000);
  const tabs = await Promise.all([context.newPage(), context.newPage(), context.newPage()]);
  await Promise.all(tabs.map((tab) => tab.goto('/account')));
  for (const tab of tabs) await expectAccount(tab, email);
  const after = await credentialCookie(context);
  expect(after?.value).toBeTruthy();
  expect(after?.value).not.toBe(before?.value);
});

/** Each listener gives the test a separate edge-verified visitor, independent of request headers. */
async function trustedEdge(upstream: string, verifiedAddress: string) {
  const server = createServer((incoming, response) => {
    const outgoing = request(
      upstream,
      {
        method: incoming.method,
        path: incoming.url,
        headers: {
          ...incoming.headers,
          'x-forwarded-for': verifiedAddress,
          'x-forwarded-host': incoming.headers.host,
          'x-forwarded-proto': 'http',
        },
      },
      (upstreamResponse) => {
        response.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
        upstreamResponse.pipe(response);
      },
    );
    outgoing.on('error', (error) => response.destroy(error));
    incoming.pipe(outgoing);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    url: `http://localhost:${String((server.address() as AddressInfo).port)}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      }),
  };
}

test('keeps forged forwarding headers in the same rate-limit bucket behind a trusted edge', async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  if (!baseURL) throw new Error('The live suite requires a Next.js upstream URL.');
  const first = await trustedEdge(baseURL, '198.51.100.251');
  const second = await trustedEdge(baseURL, '198.51.100.252');
  const other = await browser.newContext({ baseURL: second.url });
  try {
    const email = uniqueEmail('live-limit');
    const otherPage = await other.newPage();
    await register(otherPage, { email, password: PASSWORD, displayName: 'Limit' });
    await expectAccount(otherPage, email);
    await other.clearCookies();

    for (let attempt = 0; attempt < 10; attempt += 1) {
      await context.setExtraHTTPHeaders({ 'x-forwarded-for': `203.0.113.${String(attempt + 1)}` });
      await signIn(page, { email, password: 'wrong password attempt' }, first.url);
      await expect(
        page.getByRole('alert').filter({ hasText: t.errors.invalidCredentials }),
      ).toBeVisible();
    }
    await context.setExtraHTTPHeaders({ 'x-forwarded-for': '203.0.113.11, 203.0.113.12' });
    await signIn(page, { email, password: PASSWORD }, first.url);
    await expect(page.getByRole('alert').filter({ hasText: t.errors.rateLimited })).toBeVisible();

    await other.setExtraHTTPHeaders({ 'x-forwarded-for': '203.0.113.11, 203.0.113.12' });
    await signIn(otherPage, { email, password: PASSWORD });
    await expectAccount(otherPage, email);
  } finally {
    await other.close();
    await Promise.all([first.close(), second.close()]);
  }
});

test('reports the API as unavailable and allows fresh sign-in after restart', async ({ page }) => {
  const stop = process.env.LIVE_API_STOP_COMMAND;
  const start = process.env.LIVE_API_START_COMMAND;
  test.skip(!stop || !start, 'LIVE_API_STOP_COMMAND and LIVE_API_START_COMMAND are not set');
  test.setTimeout(180_000);
  const [stopFile, ...stopArgs] = JSON.parse(stop ?? '') as [string, ...string[]];
  const [startFile, ...startArgs] = JSON.parse(start ?? '') as [string, ...string[]];
  const email = uniqueEmail('live-outage');
  await register(page, { email, password: PASSWORD, displayName: 'Outage' });
  await expectAccount(page, email);

  execFileSync(stopFile, stopArgs, { stdio: 'ignore' });
  try {
    await page.context().clearCookies();
    await signIn(page, { email, password: PASSWORD });
    await expect(page.getByRole('alert').filter({ hasText: t.errors.unavailable })).toBeVisible();
  } finally {
    execFileSync(startFile, startArgs, { stdio: 'ignore' });
  }
  await signIn(page, { email, password: PASSWORD });
  await expectAccount(page, email);
});

test('@after-mobile signs in on the web with the account registered on mobile', async ({
  page,
}) => {
  test.skip(mobile.email === '', 'LIVE_MOBILE_EMAIL is not set');
  await signIn(page, mobile);
  await expectAccount(page, mobile.email);
});
