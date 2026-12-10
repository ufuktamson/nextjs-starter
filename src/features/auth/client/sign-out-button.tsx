'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useFormStatus } from 'react-dom';

import { Button } from '@/core/ui/button';

function SubmitButton() {
  const t = useTranslations('Auth.account');
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" disabled={pending}>
      {pending ? t('signingOut') : t('signOut')}
    </Button>
  );
}

/** A real form, so sign-out also works before JavaScript loads. */
export function SignOutButton({ action }: { action: (formData: FormData) => Promise<void> }) {
  const locale = useLocale();
  return (
    <form action={action}>
      <input type="hidden" name="locale" value={locale} />
      <SubmitButton />
    </form>
  );
}
