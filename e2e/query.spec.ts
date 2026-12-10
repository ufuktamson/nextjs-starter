// @module query (the whole file belongs to the optional query module)
import status from '../src/features/status/messages/en.json' with { type: 'json' };
import { expect, test } from './fixtures';

const t = status.Status;

test('shows the service status fetched in the browser', async ({ page }) => {
  await page.goto('/');
  const section = page.getByRole('region', { name: t.title });
  await expect(section.getByRole('status')).toContainText(t.online);
  const refetch = page.waitForResponse('**/api/health');
  await section.getByRole('button', { name: t.refresh }).click();
  expect((await refetch).status()).toBe(200);
});

test.describe('unreachable server', () => {
  // The aborted health check is logged by the browser.
  test.use({ allowedConsoleErrors: [/ERR_FAILED/] });

  test('reports the service as unreachable when the health check fails', async ({ page }) => {
    await page.route('**/api/health', (route) => route.abort());
    await page.goto('/');
    const section = page.getByRole('region', { name: t.title });
    await expect(section.getByRole('status')).toContainText(t.offline, { timeout: 15_000 });
  });
});
