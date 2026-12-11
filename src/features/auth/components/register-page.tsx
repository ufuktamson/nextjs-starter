import { getTranslations } from 'next-intl/server';

import { Link } from '@/core/i18n';

import { RegisterForm } from '../client/register-form';
import { safeReturnTo } from '../return-to';
import { register } from '../server/actions';

import { AuthPage } from './auth-page';

interface Props {
  searchParams: Record<string, string | string[] | undefined>;
}

export async function RegisterPage({ searchParams }: Props) {
  const t = await getTranslations('Auth.register');
  const returnTo = safeReturnTo(searchParams.returnTo);
  return (
    <AuthPage
      title={t('title')}
      description={t('intro')}
      footer={
        <>
          {t('haveAccount')}{' '}
          <Link href="/sign-in" className="underline">
            {t('signInLink')}
          </Link>
        </>
      }
    >
      <RegisterForm action={register} returnTo={returnTo} />
    </AuthPage>
  );
}
