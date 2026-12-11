import { getTranslations } from 'next-intl/server';

import { Link } from '@/core/i18n';

import { SignInForm } from '../client/sign-in-form';
import { safeReturnTo } from '../return-to';
import { signIn } from '../server/actions';

import { AuthPage } from './auth-page';

interface Props {
  searchParams: Record<string, string | string[] | undefined>;
}

export async function SignInPage({ searchParams }: Props) {
  const t = await getTranslations('Auth.signIn');
  const returnTo = safeReturnTo(searchParams.returnTo);
  const registerQuery = returnTo === '/' ? {} : { returnTo };
  return (
    <AuthPage
      title={t('title')}
      description={t('intro')}
      footer={
        <>
          {t('noAccount')}{' '}
          <Link href={{ pathname: '/register', query: registerQuery }} className="underline">
            {t('registerLink')}
          </Link>
        </>
      }
    >
      <SignInForm
        action={signIn}
        returnTo={returnTo}
        initialFailure={searchParams.reason === 'unavailable' ? 'unavailable' : undefined}
      />
    </AuthPage>
  );
}
