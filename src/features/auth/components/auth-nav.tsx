import { getTranslations } from 'next-intl/server';

import { hasSession } from '../server/render';
import { AuthNavLink } from '../client/auth-nav-link';

/** Header entry: "Account" with a session cookie, otherwise "Sign in". */
export async function AuthNav() {
  const [t, signedIn] = await Promise.all([getTranslations('Auth.nav'), hasSession()]);
  return signedIn ? (
    <AuthNavLink href="/account">{t('account')}</AuthNavLink>
  ) : (
    <AuthNavLink href="/sign-in">{t('signIn')}</AuthNavLink>
  );
}
