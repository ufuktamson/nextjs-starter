import { getTranslations } from 'next-intl/server';

import { Link } from '@/core/i18n';
import { Card, CardContent } from '@/core/ui/card';

import { RegisterForm } from '../client/register-form';
import { safeReturnTo } from '../return-to';
import { register } from '../server/actions';

interface Props {
  searchParams: Record<string, string | string[] | undefined>;
}

export async function RegisterPage({ searchParams }: Props) {
  const t = await getTranslations('Auth.register');
  const returnTo = safeReturnTo(searchParams.returnTo);
  return (
    <div className="flex max-w-md flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
      <Card>
        <CardContent>
          <RegisterForm action={register} returnTo={returnTo} />
        </CardContent>
      </Card>
      <p className="text-sm">
        {t('haveAccount')}{' '}
        <Link href="/sign-in" className="underline">
          {t('signInLink')}
        </Link>
      </p>
    </div>
  );
}
