import { beforeEach, describe, expect, it, vi } from 'vitest';

import { nextHeadersMock, request } from '@/test/next-request';

import { feedbackSchema } from './schemas';
import { submitFeedback } from './server/actions';

vi.mock('next/headers', () => nextHeadersMock);

const valid = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  topic: 'idea',
  message: 'A starter with real tests.',
};

describe('feedbackSchema', () => {
  it('accepts a valid message and trims text', async () => {
    await expect(feedbackSchema.validate({ ...valid, name: '  Ada  ' })).resolves.toMatchObject({
      name: 'Ada',
    });
  });

  it.each([
    [{ name: '' }, 'nameRequired'],
    [{ name: 'x'.repeat(81) }, 'nameTooLong'],
    [{ email: '' }, 'emailRequired'],
    [{ email: 'not-an-email' }, 'emailInvalid'],
    [{ topic: 'complaint' }, 'topicRequired'],
    [{ message: '' }, 'messageRequired'],
    [{ message: 'too short' }, 'messageTooShort'],
    [{ message: 'x'.repeat(1001) }, 'messageTooLong'],
  ])('rejects %o with %s', async (override, key) => {
    await expect(feedbackSchema.validate({ ...valid, ...override })).rejects.toThrow(key);
  });
});

describe('submitFeedback (Server Action)', () => {
  beforeEach(() => {
    request.reset();
    request.headers.set('x-request-id', 'req-feedback-1');
  });

  it('validates on the server, independent of the client', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await submitFeedback({ name: '', email: 'bad', topic: 'x', message: 'short' });
    expect(result).toEqual({
      status: 'invalid',
      fieldErrors: {
        name: 'nameRequired',
        email: 'emailInvalid',
        topic: 'topicRequired',
        message: 'messageTooShort',
      },
    });
  });

  it('accepts valid input and logs metadata without the message body or email', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await submitFeedback(valid);
    expect(result.status).toBe('success');
    expect(result.status === 'success' ? result.reference : '').toMatch(/^[0-9a-f]{8}$/);
    const line = String(log.mock.calls.at(-1)?.[0]);
    expect(JSON.parse(line)).toMatchObject({
      msg: 'feedback received',
      requestId: 'req-feedback-1',
      topic: 'idea',
      messageLength: valid.message.length,
    });
    expect(line).not.toContain(valid.message);
    expect(line).not.toContain(valid.email);
  });

  it('treats non-object input as invalid instead of failing', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await expect(submitFeedback('nope')).resolves.toMatchObject({ status: 'invalid' });
  });
});
