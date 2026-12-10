'use server';

import { ValidationError } from 'yup';

import { getRequestLogger } from '@/core/logging/logger';

import { feedbackSchema, type FeedbackField, type FeedbackResult } from '../schemas';

/**
 * Receives feedback. The input is untrusted: it is validated again with the form's schema.
 * Nothing is stored, and the message body is never logged.
 */
export async function submitFeedback(input: unknown): Promise<FeedbackResult> {
  const log = await getRequestLogger();
  try {
    const value = await feedbackSchema.validate(input, { abortEarly: false, stripUnknown: true });
    const reference = crypto.randomUUID().slice(0, 8);
    log.info('feedback received', {
      reference,
      topic: value.topic,
      messageLength: value.message.length,
    });
    return { status: 'success', reference };
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    const fieldErrors: Partial<Record<FeedbackField, string>> = {};
    for (const issue of error.inner) {
      const field = issue.path as FeedbackField | undefined;
      if (field && !(field in fieldErrors)) fieldErrors[field] = issue.message;
    }
    log.warn('feedback rejected', { fields: Object.keys(fieldErrors) });
    return { status: 'invalid', fieldErrors };
  }
}
