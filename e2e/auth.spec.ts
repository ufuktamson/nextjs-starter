// @module auth (the whole file belongs to the optional auth module)
import type { BrowserContext, Page } from '@playwright/test';

import auth from '../src/features/auth/messages/en.json' with { type: 'json' };
import layout from '../messages/en.json' with { type: 'json' };
import identity from '../site.identity.json' with { type: 'json' };
import { expect, expectAccessible, test, uniqueEmail } from './fixtures';

const t = auth.Auth;
const stubUrl = `http://127.0.0.1:${process.env.E2E_AUTH_STUB_PORT ?? '4110'}`;
const DEMO = { email: 'demo@example.com', password: 'demo-password' };
const COOKIE = `__Host-${identity.cookiePrefix}-session`;

async function signIn(page: Page, credentials: { email: string; password: string }) {
  await page.getByLabel(t.signIn.email).fill(credentials.email);
  await page.getByLabel(t.signIn.password).fill(credentials.password);
  await page.getByRole('button', { name: t.signIn.submit }).click();
}

async function registerAccount(page: Page, email: string) {
  await page.goto('/register?returnTo=%2Faccount');
  await page.getByLabel(t.register.displayName).fill('E2E User');
  await page.getByLabel(t.register.email).fill(email);
  await page.getByLabel(t.register.password).fill('correct-horse-battery');
  await page.getByRole('button', { name: t.register.submit }).click();
  await expect(page).toHaveURL('/account');
}

async function sessionCookie(context: BrowserContext) {
  const jar = await context.cookies();
  const selector = jar.find((cookie) => cookie.name === COOKIE);
  // The selector is `<generation>.<MAC>`; the credential cookie is named after the generation.
  const generation = selector?.value.split('.')[0] ?? '';
  return jar.find((cookie) => cookie.name === `${COOKIE}-${generation}`);
}

/** Force refresh for this test's account without affecting other Playwright workers. */
async function expireAccessTokens(page: Page, email: string) {
  const response = await page.request.post(`${stubUrl}/__stub/access-tokens/expire`, {
    data: { email },
  });
  expect(response.ok()).toBe(true);
}

test('protects the account page and returns to it after sign-in', async ({ page, context }) => {
  const response = await page.goto('/account');
  expect(response?.request().redirectedFrom()?.url()).toMatch(/\/account$/);
  await expect(page).toHaveURL('/sign-in?returnTo=%2Faccount');
  await expectAccessible(page);

  await signIn(page, DEMO);
  await expect(page).toHaveURL('/account');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.account.title);
  await expect(page.getByText(DEMO.email)).toBeVisible();
  const nav = page.getByRole('navigation', { name: layout.Layout.primaryNavigation });
  await expect(nav.getByRole('link', { name: t.nav.account })).toBeVisible();
  // After a client-side navigation the title streams in after the page content; scan once it has.
  await expect(page).toHaveTitle(`${t.account.title} · ${identity.displayName}`);
  await expectAccessible(page);

  const cookie = await sessionCookie(context);
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
  expect(cookie?.domain).toBe('localhost');
  // The cookie is encrypted: neither tokens nor the email appear in it.
  expect(cookie?.value).toMatch(/^v1\./);
  expect(cookie?.value).not.toContain('demo');
  expect(await page.evaluate(() => document.cookie)).not.toContain(COOKIE);
});

test('shows validation and credential errors without leaking details', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByRole('button', { name: t.signIn.submit }).click();
  await expect(page.getByText(t.errors.emailRequired)).toBeVisible();
  await expect(page.getByText(t.errors.passwordRequired)).toBeVisible();

  await signIn(page, { email: uniqueEmail('nobody'), password: 'wrong-password' });
  // Next.js adds an empty route announcer with role=alert; match the form's alert by its text.
  await expect(
    page.getByRole('alert').filter({ hasText: t.errors.invalidCredentials }),
  ).toBeVisible();
  await expect(page).toHaveURL('/sign-in');
});

test('registers, signs out and protects the account again', async ({ page }) => {
  const email = uniqueEmail('register');
  await registerAccount(page, email);
  await expect(page.getByText(email)).toBeVisible();

  await page.getByRole('button', { name: t.account.signOut }).click();
  await expect(page).toHaveURL('/');
  const nav = page.getByRole('navigation', { name: layout.Layout.primaryNavigation });
  await expect(nav.getByRole('link', { name: t.nav.signIn })).toBeVisible();
  await page.goto('/account');
  await expect(page).toHaveURL('/sign-in?returnTo=%2Faccount');
});

test('keeps the document theme through account changes and navigation', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  const email = uniqueEmail('theme-account');
  await page.getByRole('link', { name: t.nav.signIn }).click();
  await page.getByRole('link', { name: t.signIn.registerLink }).click();
  await page.getByLabel(t.register.displayName).fill('Theme User');
  await page.getByLabel(t.register.email).fill(email);
  await page.getByLabel(t.register.password).fill('correct-horse-battery');
  await page.getByRole('button', { name: t.register.submit }).click();
  const nav = page.getByRole('navigation', { name: layout.Layout.primaryNavigation });
  await nav.getByRole('link', { name: t.nav.account }).click();
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await page.getByRole('button', { name: t.account.signOut }).click();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
});

test('rejects a second registration with the same email', async ({ page }) => {
  const email = uniqueEmail('taken');
  await registerAccount(page, email);
  await page.context().clearCookies();
  await page.goto('/register');
  await page.getByLabel(t.register.displayName).fill('Someone Else');
  await page.getByLabel(t.register.email).fill(email);
  await page.getByLabel(t.register.password).fill('another-long-password');
  await page.getByRole('button', { name: t.register.submit }).click();
  await expect(page.getByText(t.errors.emailTaken)).toBeVisible();
  await expectAccessible(page);
});

test('refreshes an expired access token transparently and rotates the cookie', async ({
  page,
  context,
}) => {
  const email = uniqueEmail('refresh');
  await registerAccount(page, email);
  const before = await sessionCookie(context);

  await expireAccessTokens(page, email);
  await page.reload();
  await expect(page).toHaveURL('/account');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.account.title);
  const after = await sessionCookie(context);
  expect(after?.value).toBeTruthy();
  expect(after?.value).not.toBe(before?.value);
});

test('refreshes once when several tabs need it at the same time', async ({ page, context }) => {
  const email = uniqueEmail('concurrent');
  await registerAccount(page, email);
  await expireAccessTokens(page, email);

  const tabs = await Promise.all([context.newPage(), context.newPage(), context.newPage()]);
  await Promise.all(tabs.map((tab) => tab.goto('/account')));
  for (const tab of tabs) {
    await expect(tab).toHaveURL('/account');
    await expect(tab.getByRole('heading', { level: 1 })).toHaveText(t.account.title);
  }
});

test('a new sign-in revokes the previous session in the same browser', async ({
  page,
  context,
  browser,
}) => {
  const email = uniqueEmail('first');
  await registerAccount(page, email);
  const first = (await context.cookies()).filter((cookie) => cookie.name.startsWith(COOKIE));
  expect(first).toHaveLength(2);

  const second = uniqueEmail('second');
  await registerAccount(page, second);
  await expect(page.getByText(second)).toBeVisible();

  // Replay the first account's cookie in a fresh browser after its access token expired: the
  // revoked family cannot be refreshed, so the credential is retired.
  await expireAccessTokens(page, email);
  const replay = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  await replay.addCookies(first);
  const replayPage = await replay.newPage();
  await replayPage.goto('/account');
  await expect(replayPage).toHaveURL(/\/sign-in\?returnTo=%2Faccount/);
  expect((await replay.cookies()).some((cookie) => cookie.name.includes('-ended-'))).toBe(true);
  await replay.close();
});

for (const change of ['sign-out', 'account switch'] as const) {
  test(`a delayed refresh cannot undo ${change}`, async ({ page, context, playwright }) => {
    const email = uniqueEmail('delayed');
    await registerAccount(page, email);
    await expireAccessTokens(page, email);
    const url = new URL('/api/auth/refresh?returnTo=%2Faccount', page.url());
    const stale = await playwright.request.newContext({
      storageState: await context.storageState(),
    });
    const refresh = await stale.get(url.href, { maxRedirects: 0 });
    expect(refresh.status()).toBe(303);
    expect(refresh.headers().location).toBe('/account');
    const cookies = refresh.headersArray().filter(({ name }) => name === 'set-cookie');
    expect(cookies.length).toBe(1);
    const [cookie] = cookies;
    if (!cookie) throw new Error('Refresh did not return a credential cookie');
    const credential = cookie.value.split(';')[0];
    expect(credential?.startsWith(`${COOKIE}-`)).toBe(true);

    const replacement = change === 'account switch' ? uniqueEmail('replacement') : null;
    if (replacement) await registerAccount(page, replacement);
    else {
      await page.getByRole('button', { name: t.account.signOut }).click();
      await expect(page).toHaveURL('/');
    }

    // Deliver the real response only now, through browser networking so Chromium applies its
    // Set-Cookie after the sign-out or account switch response.
    await page.route(url.href, (route) =>
      route.fulfill({ status: 303, headers: { 'set-cookie': cookie.value, location: '/account' } }),
    );
    await page.goto(url.href);
    expect(
      (await context.cookies()).some(({ name, value }) => `${name}=${value}` === credential),
    ).toBe(true);
    await page.goto('/account');
    if (replacement) {
      await expect(page).toHaveURL('/account');
      await expect(page.getByText(replacement)).toBeVisible();
    } else {
      await expect(page).toHaveURL('/sign-in?returnTo=%2Faccount');
    }
    await stale.dispose();
  });
}

test.describe('cross-site requests', () => {
  // The aborted browser request below is logged as a failed fetch.
  test.use({ allowedConsoleErrors: [/ERR_FAILED|Failed to fetch/] });

  test('rejects a sign-in Server Action replayed from another origin', async ({ page }) => {
    await page.goto('/sign-in');
    let captured: { headers: Record<string, string>; body: string } | undefined;
    await page.route('**/sign-in', async (route) => {
      const request = route.request();
      if (request.method() !== 'POST') return route.continue();
      captured = { headers: request.headers(), body: request.postData() ?? '' };
      return route.abort();
    });
    await signIn(page, DEMO);
    await expect.poll(() => captured).toBeDefined();
    if (!captured) return;

    const forged = await page.request.post('/sign-in', {
      headers: { ...captured.headers, origin: 'https://attacker.example' },
      data: captured.body,
      maxRedirects: 0,
    });
    expect(forged.status()).toBeGreaterThanOrEqual(400);
    expect(forged.headers()['set-cookie'] ?? '').not.toContain(COOKIE);

    // Control: the identical request from the real origin signs in, so the rejection above is
    // caused by the Origin check and not by a malformed replay.
    const genuine = await page.request.post('/sign-in', {
      headers: captured.headers,
      data: captured.body,
      maxRedirects: 0,
    });
    expect(genuine.headers()['set-cookie'] ?? '').toContain(COOKIE);
  });
});

// @locale tr:start
test.describe('Turkish', () => {
  test('keeps the locale through the sign-in redirect', async ({ page }) => {
    await page.goto('/tr/account');
    await expect(page).toHaveURL('/tr/sign-in?returnTo=%2Ftr%2Faccount');
    await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
    await expectAccessible(page);
  });
});
// @locale tr:end
