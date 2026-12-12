import home from '../src/features/home/messages/en.json' with { type: 'json' };
import homeTr from '../src/features/home/messages/tr.json' with { type: 'json' }; // @locale tr
import feedback from '../src/features/feedback/messages/en.json' with { type: 'json' };
import settings from '../src/features/settings/messages/en.json' with { type: 'json' };
import settingsTr from '../src/features/settings/messages/tr.json' with { type: 'json' }; // @locale tr
import layout from '../messages/en.json' with { type: 'json' };
import layoutTr from '../messages/tr.json' with { type: 'json' }; // @locale tr
import identity from '../site.identity.json' with { type: 'json' };
import { expect, expectAccessible, test } from './fixtures';

test.describe('pages', () => {
  test('home renders server-first with navigation and a skip link', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(home.Home.title);
    const nav = page.getByRole('navigation', { name: layout.Layout.primaryNavigation });
    await expect(nav.getByRole('link', { name: layout.Layout.home })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: layout.Layout.skipToContent });
    await expect(skip).toBeFocused();
    await skip.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    await expectAccessible(page);
  });

  test('navigates between pages with the header links', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: layout.Layout.primaryNavigation });
    await nav.getByRole('link', { name: layout.Layout.settings }).click();
    await expect(page).toHaveURL('/settings');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(settings.Settings.title);
    // After a client-side navigation the title streams in after the page content; scan once it has.
    await expect(page).toHaveTitle(`${settings.Settings.title} · ${identity.displayName}`);
    await expectAccessible(page);
  });

  test.describe('not found', () => {
    // The browser logs the 404 document response itself; any other error still fails the test.
    test.use({ allowedConsoleErrors: [/status of 404/] });

    test('unknown paths answer 404 with the not-found page', async ({ page }) => {
      const response = await page.goto('/does-not-exist');
      expect(response?.status()).toBe(404);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(layout.Errors.notFoundTitle);
      await expectAccessible(page);
    });
  });
});

// @locale tr:start
test.describe('Turkish', () => {
  test('serves /tr in Turkish with lang="tr"', async ({ page }) => {
    await page.goto('/tr');
    await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(homeTr.Home.title);
    await expectAccessible(page);
  });

  test('switches language in Settings and keeps it in the address', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('radio', { name: settings.Settings.themeDark }).click();
    await page.getByRole('link', { name: 'Türkçe' }).click();
    await expect(page).toHaveURL('/tr/settings');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(settingsTr.Settings.title);
    await page
      .getByRole('navigation', { name: layoutTr.Layout.primaryNavigation })
      .getByRole('link', { name: layoutTr.Layout.home })
      .click();
    await expect(page).toHaveURL('/tr');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  });

  test.describe('with a Turkish browser', () => {
    test.use({ locale: 'tr-TR' });

    test('redirects the first visit to /tr', async ({ page }) => {
      await page.goto('/');
      await expect(page).toHaveURL('/tr');
      await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
    });
  });
});
// @locale tr:end

test.describe('theme', () => {
  test('applies, stores and restores the chosen theme', async ({ page }) => {
    await page.goto('/settings');
    const group = page.getByRole('radiogroup', { name: settings.Settings.themeHeading });
    await expect(group.getByRole('radio', { name: settings.Settings.themeSystem })).toBeChecked();
    await group.getByRole('radio', { name: settings.Settings.themeDark }).click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expect(group.getByRole('radio', { name: settings.Settings.themeDark })).toBeChecked();
  });

  test.describe('dark color scheme', () => {
    test.use({ colorScheme: 'dark' });

    test('follows the system and stays accessible', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('html')).toHaveClass(/\bdark\b/);
      await expectAccessible(page);
    });
  });
});

test.describe('feedback form', () => {
  const t = feedback.Feedback;

  test('validates in the browser, then submits through the Server Action', async ({ page }) => {
    await page.goto('/feedback');
    await page.getByRole('button', { name: t.submit }).click();
    await expect(page.getByText(t.errors.nameRequired)).toBeVisible();
    await expect(page.getByLabel(t.name)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel(t.name)).toBeFocused();

    await page.getByLabel(t.name).fill('Ada Lovelace');
    await page.getByLabel(t.email).fill('ada@example.com');
    await page.getByLabel(t.topic).selectOption('idea');
    await page.getByLabel(t.message).fill('A short but valid message.');
    await page.getByRole('button', { name: t.submit }).click();
    // "Thank you. Your feedback was received (reference {reference})." with a server-made id.
    const success = new RegExp(
      t.success.replace(/[.()]/g, '\\$&').replace('{reference}', '[\\w-]+'),
    );
    await expect(page.getByRole('status').filter({ hasText: success })).toBeVisible();
    await expectAccessible(page);
  });
});

test.describe('HTTP', () => {
  test('sends the security headers and a nonce-based CSP', async ({ request }) => {
    const response = await request.get('/');
    const headers = response.headers();
    const csp = headers['content-security-policy'] ?? '';
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['strict-transport-security']).toContain('max-age=');
    expect(headers['x-request-id']).toMatch(/^[\w-]{8,}$/);
    expect(headers['x-powered-by']).toBeUndefined();
  });

  test('uses a fresh nonce for every response', async ({ request }) => {
    const nonce = async () =>
      /'nonce-([^']+)'/.exec(
        (await request.get('/')).headers()['content-security-policy'] ?? '',
      )?.[1];
    expect(await nonce()).not.toBe(await nonce());
  });

  test('reports health as JSON', async ({ request }) => {
    const response = await request.get('/api/health');
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'ok' });
  });
});
