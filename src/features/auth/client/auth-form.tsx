'use client';

import { unstable_rethrow } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useForm, type DefaultValues, type Path, type Resolver } from 'react-hook-form';

import { Alert, AlertDescription } from '@/core/ui/alert';
import { Button } from '@/core/ui/button';
import { Input } from '@/core/ui/input';
import { Label } from '@/core/ui/label';

import type { AuthActionResult, AuthFailure } from '../schemas';

interface AuthField<T> {
  name: Path<T>;
  label: string;
  type: 'email' | 'password' | 'text';
  autoComplete: string;
  hint?: string;
}

type Values = Record<string, string>;

interface AuthFormProps<T extends Values> {
  /** yupResolver(schema): the same Yup schema the Server Action validates with. */
  resolver: Resolver<T>;
  fields: AuthField<T>[];
  defaultValues: T;
  /** Server Action; it redirects on success and returns only failures. */
  action: (input: T & { returnTo: string }) => Promise<AuthActionResult | undefined>;
  returnTo: string;
  submitLabel: string;
  submittingLabel: string;
  initialFailure?: AuthFailure | undefined;
}

/** Shared sign-in and registration form: Yup in the browser, the same schema on the server. */
export function AuthForm<T extends Values>({
  resolver,
  fields,
  defaultValues,
  action,
  returnTo,
  submitLabel,
  submittingLabel,
  initialFailure,
}: AuthFormProps<T>) {
  const t = useTranslations('Auth.errors');
  const id = useId();
  const [failure, setFailure] = useState<AuthFailure | undefined>(initialFailure);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<T>({
    resolver,
    defaultValues: defaultValues as DefaultValues<T>,
    mode: 'onTouched',
  });

  const onSubmit = handleSubmit(async (values) => {
    setFailure(undefined);
    let result: AuthActionResult | undefined;
    try {
      result = await action({ ...values, returnTo });
    } catch (error) {
      unstable_rethrow(error); // a redirect or other Next.js control flow is not a failure
      setFailure('unavailable');
      return;
    }
    if (!result) return; // redirected
    if (result.status === 'error') {
      setFailure(result.failure);
      return;
    }
    for (const [name, key] of Object.entries(result.fieldErrors)) {
      setError(name as Path<T>, { type: 'server', message: key }, { shouldFocus: true });
    }
  });

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-5">
      {failure ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t(failure)}</AlertDescription>
        </Alert>
      ) : null}
      {fields.map((field) => {
        const error = errors[field.name];
        const inputId = `${id}-${field.name}`;
        const describedBy = [
          error ? `${inputId}-error` : null,
          field.hint ? `${inputId}-hint` : null,
        ].filter(Boolean);
        return (
          <div key={field.name} className="flex flex-col gap-2">
            <Label htmlFor={inputId}>{field.label}</Label>
            <Input
              id={inputId}
              type={field.type}
              autoComplete={field.autoComplete}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy.length > 0 ? describedBy.join(' ') : undefined}
              {...register(field.name)}
            />
            {field.hint ? (
              <p id={`${inputId}-hint`} className="text-sm text-muted-foreground">
                {field.hint}
              </p>
            ) : null}
            {typeof error?.message === 'string' ? (
              <p id={`${inputId}-error`} className="text-sm text-destructive">
                {t(error.message as AuthFailure)}
              </p>
            ) : null}
          </div>
        );
      })}
      <div>
        <Button className="w-full" type="submit" disabled={isSubmitting}>
          {isSubmitting ? submittingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
