import { getTranslations } from 'next-intl/server';

import { Card, CardContent, CardFooter } from '@/core/ui/card';

import { SignOutButton } from '../client/sign-out-button';
import { signOut } from '../server/actions';
import { requireUser } from '../server/render';

export async function AccountPage() {
  const [t, user] = await Promise.all([getTranslations('Auth.account'), requireUser()]);
  const rows = [
    { label: t('displayName'), value: user.displayName },
    { label: t('email'), value: user.email },
    { label: t('roles'), value: user.roles.join(', ') },
  ];
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
      <Card>
        <CardContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3">
            {rows.map((row) => (
              <div key={row.label} className="contents">
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="font-medium break-all">{row.value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
        <CardFooter>
          <SignOutButton action={signOut} />
        </CardFooter>
      </Card>
    </div>
  );
}
