'use client';

import { yupResolver } from '@hookform/resolvers/yup';
import { useTranslations } from 'next-intl';

import {
  signInSchema,
  type AuthActionResult,
  type AuthFailure,
  type SignInInput,
} from '../schemas';
import { AuthForm } from './auth-form';

interface Props {
  action: (input: SignInInput & { returnTo: string }) => Promise<AuthActionResult>;
  returnTo: string;
  initialFailure?: AuthFailure | undefined;
}

export function SignInForm({ action, returnTo, initialFailure }: Props) {
  const t = useTranslations('Auth.signIn');
  return (
    <AuthForm<SignInInput>
      resolver={yupResolver(signInSchema)}
      defaultValues={{ email: '', password: '' }}
      fields={[
        { name: 'email', label: t('email'), type: 'email', autoComplete: 'email' },
        {
          name: 'password',
          label: t('password'),
          type: 'password',
          autoComplete: 'current-password',
        },
      ]}
      action={action}
      returnTo={returnTo}
      submitLabel={t('submit')}
      submittingLabel={t('submitting')}
      initialFailure={initialFailure}
    />
  );
}
