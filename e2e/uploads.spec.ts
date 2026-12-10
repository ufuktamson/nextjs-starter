// @module uploads (the whole file belongs to the optional uploads module)
import { createHash } from 'node:crypto';

import uploads from '../src/features/uploads/messages/en.json' with { type: 'json' };
import { expect, expectAccessible, test } from './fixtures';

const t = uploads.Uploads;

test('uploads a file with progress and shows its server-computed SHA-256', async ({ page }) => {
  const content = Buffer.from('Hello from the end-to-end test.\n');
  await page.goto('/uploads');
  await expectAccessible(page);
  await page
    .getByLabel(t.file)
    .setInputFiles({ name: 'hello.txt', mimeType: 'text/plain', buffer: content });
  await page.getByRole('button', { name: t.submit }).click();

  const result = page.getByRole('status');
  await expect(result).toContainText('hello.txt');
  await expect(result).toContainText(createHash('sha256').update(content).digest('hex'));
  await expectAccessible(page);
});

test.describe('rejected content', () => {
  // The browser logs the 415 response of the upload request.
  test.use({ allowedConsoleErrors: [/status of 415/] });

  test('rejects a file whose content does not match its type', async ({ page }) => {
    await page.goto('/uploads');
    await page.getByLabel(t.file).setInputFiles({
      name: 'fake.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not really a PNG image'),
    });
    await page.getByRole('button', { name: t.submit }).click();
    // Next.js adds an empty route announcer with role=alert; match the form's alert by its text.
    await expect(page.getByRole('alert').filter({ hasText: t.errors.fileType })).toBeVisible();
  });
});

test('the upload endpoint refuses cross-origin requests', async ({ request }) => {
  const response = await request.post('/api/uploads', {
    headers: { origin: 'https://attacker.example' },
    multipart: {
      file: { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('cross-site') },
    },
  });
  expect(response.status()).toBe(403);
  expect(response.headers()['content-type']).toContain('application/problem+json');
});
