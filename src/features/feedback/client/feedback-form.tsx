'use client';

import { yupResolver } from '@hookform/resolvers/yup';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useForm, type FieldError } from 'react-hook-form';

import { Alert, AlertDescription } from '@/core/ui/alert';
import { Button } from '@/core/ui/button';
import { Input } from '@/core/ui/input';
import { Label } from '@/core/ui/label';
import { Textarea } from '@/core/ui/textarea';

import {
  FEEDBACK_TOPICS,
  feedbackSchema,
  type FeedbackField,
  type FeedbackInput,
  type FeedbackResult,
} from '../schemas';

type Outcome = { kind: 'success'; reference: string } | { kind: 'failure' } | null;

interface FeedbackFormProps {
  /** The Server Action. Injected so that tests can replace the network boundary. */
  action: (input: FeedbackInput) => Promise<FeedbackResult>;
}

export function FeedbackForm({ action }: FeedbackFormProps) {
  const t = useTranslations('Feedback');
  const id = useId();
  const [outcome, setOutcome] = useState<Outcome>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FeedbackInput>({
    resolver: yupResolver(feedbackSchema),
    defaultValues: { name: '', email: '', topic: undefined, message: '' },
    mode: 'onTouched',
  });

  const onSubmit = handleSubmit(async (values) => {
    setOutcome(null);
    try {
      const result = await action(values);
      if (result.status === 'success') {
        reset();
        setOutcome({ kind: 'success', reference: result.reference });
        return;
      }
      for (const [field, key] of Object.entries(result.fieldErrors)) {
        setError(field as FeedbackField, { type: 'server', message: key }, { shouldFocus: true });
      }
    } catch {
      setOutcome({ kind: 'failure' });
    }
  });

  const fieldProps = (field: FeedbackField, error: FieldError | undefined, hint?: string) => ({
    id: `${id}-${field}`,
    'aria-invalid': error ? true : undefined,
    'aria-describedby':
      [error ? `${id}-${field}-error` : null, hint].filter(Boolean).join(' ') || undefined,
  });
  const errorText = (field: FeedbackField, error: FieldError | undefined) =>
    error?.message ? (
      <p id={`${id}-${field}-error`} className="text-sm text-destructive">
        {t(`errors.${error.message}` as 'errors.nameRequired')}
      </p>
    ) : null;

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-name`}>{t('name')}</Label>
          <Input autoComplete="name" {...fieldProps('name', errors.name)} {...register('name')} />
          {errorText('name', errors.name)}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-email`}>{t('email')}</Label>
          <Input
            type="email"
            autoComplete="email"
            {...fieldProps('email', errors.email)}
            {...register('email')}
          />
          {errorText('email', errors.email)}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-topic`}>{t('topic')}</Label>
        <select
          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive sm:max-w-xs"
          defaultValue=""
          {...fieldProps('topic', errors.topic)}
          {...register('topic')}
        >
          <option value="" disabled>
            {t('topicPlaceholder')}
          </option>
          {FEEDBACK_TOPICS.map((topic) => (
            <option key={topic} value={topic}>
              {t(
                topic === 'question' ? 'topicQuestion' : topic === 'bug' ? 'topicBug' : 'topicIdea',
              )}
            </option>
          ))}
        </select>
        {errorText('topic', errors.topic)}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-message`}>{t('message')}</Label>
        <Textarea
          rows={6}
          {...fieldProps('message', errors.message, `${id}-message-hint`)}
          {...register('message')}
        />
        <p id={`${id}-message-hint`} className="text-sm text-muted-foreground">
          {t('messageHint')}
        </p>
        {errorText('message', errors.message)}
      </div>
      <div role="status" aria-live="polite">
        {outcome?.kind === 'success' ? (
          <Alert>
            <AlertDescription>{t('success', { reference: outcome.reference })}</AlertDescription>
          </Alert>
        ) : null}
      </div>
      {outcome?.kind === 'failure' ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t('failure')}</AlertDescription>
        </Alert>
      ) : null}
      <div>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('submitting') : t('submit')}
        </Button>
      </div>
    </form>
  );
}
