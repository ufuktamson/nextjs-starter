import { getTranslations } from 'next-intl/server';

import { Link } from '@/core/i18n';
import { Card, CardContent } from '@/core/ui/card';

import { SignInForm } from '../client/sign-in-form';
import { safeReturnTo } from '../return-to';
import { signIn } from '../server/actions';

interface Props {
  searchParams: Record<string, string | string[] | undefined>;
}

export async function SignInPage({ searchParams }: Props) {
  const t = await getTranslations('Auth.signIn');
  const returnTo = safeReturnTo(searchParams.returnTo);
  const registerQuery = returnTo === '/' ? {} : { returnTo };
  return (
    <div className="flex max-w-md flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('intro')}</p>
      </header>
      <Card>
        <CardContent>
          <SignInForm
            action={signIn}
            returnTo={returnTo}
            initialFailure={searchParams.reason === 'unavailable' ? 'unavailable' : undefined}
          />
        </CardContent>
      </Card>
      <p className="text-sm">
        {t('noAccount')}{' '}
        <Link href={{ pathname: '/register', query: registerQuery }} className="underline">
          {t('registerLink')}
        </Link>
      </p>
    </div>
  );
}
