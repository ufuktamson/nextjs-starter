'use client';

import { yupResolver } from '@hookform/resolvers/yup';
import { useTranslations } from 'next-intl';

import { registerSchema, type AuthActionResult, type RegisterInput } from '../schemas';
import { AuthForm } from './auth-form';

interface Props {
  action: (input: RegisterInput & { returnTo: string }) => Promise<AuthActionResult>;
  returnTo: string;
}

export function RegisterForm({ action, returnTo }: Props) {
  const t = useTranslations('Auth.register');
  return (
    <AuthForm<RegisterInput>
      resolver={yupResolver(registerSchema)}
      defaultValues={{ displayName: '', email: '', password: '' }}
      fields={[
        { name: 'displayName', label: t('displayName'), type: 'text', autoComplete: 'nickname' },
        { name: 'email', label: t('email'), type: 'email', autoComplete: 'email' },
        {
          name: 'password',
          label: t('password'),
          type: 'password',
          autoComplete: 'new-password',
          hint: t('passwordHint'),
        },
      ]}
      action={action}
      returnTo={returnTo}
      submitLabel={t('submit')}
      submittingLabel={t('submitting')}
    />
  );
}
