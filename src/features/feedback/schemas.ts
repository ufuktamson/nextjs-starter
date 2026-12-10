import { object, string, type InferType } from 'yup';

export const FEEDBACK_TOPICS = ['question', 'bug', 'idea'] as const;

/**
 * Shared by the form (client) and the Server Action (server). Messages are translation keys in
 * the `Feedback.errors` namespace, so both sides report errors the same way.
 */
export const feedbackSchema = object({
  name: string().trim().required('nameRequired').max(80, 'nameTooLong'),
  email: string().trim().required('emailRequired').email('emailInvalid'),
  topic: string().required('topicRequired').oneOf(FEEDBACK_TOPICS, 'topicRequired'),
  message: string()
    .trim()
    .required('messageRequired')
    .min(10, 'messageTooShort')
    .max(1000, 'messageTooLong'),
});

export type FeedbackInput = InferType<typeof feedbackSchema>;
export type FeedbackField = keyof FeedbackInput;

export type FeedbackResult =
  | { status: 'success'; reference: string }
  | { status: 'invalid'; fieldErrors: Partial<Record<FeedbackField, string>> };
