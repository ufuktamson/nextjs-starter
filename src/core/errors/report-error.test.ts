import { describe, expect, it, vi } from 'vitest';

import { reportError } from './report-error';

describe('reportError', () => {
  it('logs the error name, message, digest and context locally', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    reportError(Object.assign(new Error('boom'), { digest: 'd1' }), { boundary: 'global' });
    expect(log).toHaveBeenCalledWith('[app] unhandled error', {
      name: 'Error',
      message: 'boom',
      digest: 'd1',
      boundary: 'global',
    });
  });
});
