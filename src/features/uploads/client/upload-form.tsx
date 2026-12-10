'use client';

import { yupResolver } from '@hookform/resolvers/yup';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';

import { isAppError } from '@/core/errors/app-error';
import { Alert, AlertDescription } from '@/core/ui/alert';
import { Button } from '@/core/ui/button';
import { Input } from '@/core/ui/input';
import { Label } from '@/core/ui/label';
import { Progress } from '@/core/ui/progress';

import { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES, type UploadResult } from '../limits';
import { uploadSchema } from '../schemas';
import { uploadFile, type UploadOptions } from './upload-client';

type Upload = (file: File, options: UploadOptions) => Promise<UploadResult>;

const FAILURES: Record<string, string> = {
  FILE_TOO_LARGE: 'fileTooLarge',
  UNSUPPORTED_FILE_TYPE: 'fileType',
  ABORTED: 'cancelled',
};

export function UploadForm({ upload = uploadFile }: { upload?: Upload }) {
  const t = useTranslations('Uploads');
  const format = useFormatter();
  const id = useId();
  const [controller, setController] = useState<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: yupResolver(uploadSchema) });

  const onSubmit = handleSubmit(async ({ files }) => {
    const file = files[0];
    if (!file) return;
    setResult(null);
    setFailure(null);
    setProgress(0);
    const abort = new AbortController();
    setController(abort);
    try {
      setResult(await upload(file, { onProgress: setProgress, signal: abort.signal }));
    } catch (error) {
      setFailure((isAppError(error) ? FAILURES[error.code] : undefined) ?? 'failed');
    } finally {
      setProgress(null);
      setController(null);
    }
  });

  const fieldError = errors.files?.message;
  const limit = format.number(MAX_UPLOAD_BYTES / 1024 / 1024, { maximumFractionDigits: 1 });

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-file`}>{t('file')}</Label>
        <Input
          id={`${id}-file`}
          type="file"
          accept={ALLOWED_UPLOAD_TYPES.join(',')}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={`${id}-hint${fieldError ? ` ${id}-error` : ''}`}
          {...register('files')}
        />
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {t('hint', { limit })}
        </p>
        {fieldError ? (
          <p id={`${id}-error`} className="text-sm text-destructive">
            {t(`errors.${fieldError}` as 'errors.fileRequired', { limit })}
          </p>
        ) : null}
      </div>
      {progress !== null ? (
        <div className="flex flex-col gap-2">
          <Progress value={progress} aria-label={t('progress')} />
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {t('percent', { percent: progress })}
          </p>
        </div>
      ) : null}
      <div role="status" aria-live="polite">
        {result ? (
          <Alert>
            <AlertDescription>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt>{t('name')}</dt>
                <dd className="break-all">{result.name}</dd>
                <dt>{t('size')}</dt>
                <dd>{format.number(result.size)} B</dd>
                <dt>{t('sha256')}</dt>
                <dd className="font-mono text-xs break-all">{result.sha256}</dd>
              </dl>
            </AlertDescription>
          </Alert>
        ) : null}
      </div>
      {failure ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            {t(`errors.${failure}` as 'errors.failed', { limit })}
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('uploading') : t('submit')}
        </Button>
        {isSubmitting ? (
          <Button type="button" variant="outline" onClick={() => controller?.abort()}>
            {t('cancel')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
