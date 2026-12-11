import path from 'node:path';

import { describe, expect, it } from 'vitest';

import config from '../../next.config';

describe('Next.js build root', () => {
  // Inside another repository (the full-stack starter's apps/web), a parent lockfile must not
  // become the root: the standalone server would move to .next/standalone/<path>/server.js.
  it('is this app folder, wherever the app is nested', () => {
    const root = path.resolve(import.meta.dirname, '../..');
    expect(config.outputFileTracingRoot).toBe(root);
    expect(config.turbopack?.root).toBe(root);
  });
});
