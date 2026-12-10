// @module state (the whole file belongs to the optional state module)
import tips from '../src/features/tips/messages/en.json' with { type: 'json' };
import { expect, test } from './fixtures';

const t = tips.Tips;

test('dismissed tips persist across reloads and can be restored in Settings', async ({ page }) => {
  await page.goto('/');
  const banner = page.getByRole('region', { name: t.title });
  const themeTip = t.dismiss.replace('{tip}', t.items.theme);
  await banner.getByRole('button', { name: themeTip }).click();
  await expect(banner.getByText(t.items.theme)).toHaveCount(0);

  await page.reload();
  await expect(banner.getByText(t.items.language)).toBeVisible();
  await expect(banner.getByText(t.items.theme)).toHaveCount(0);

  await page.goto('/settings');
  await page.getByRole('button', { name: 'Show 1 dismissed tip again' }).click();
  await expect(page.getByRole('button', { name: 'No dismissed tips' })).toBeDisabled();
  await page.goto('/');
  await expect(banner.getByText(t.items.theme)).toBeVisible();
});
