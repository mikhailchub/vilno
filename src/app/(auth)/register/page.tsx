import Link from 'next/link';

import { AuthForm } from '@/components/auth-form';
import { getDictionary } from '@/i18n';
import { resolveLocale } from '@/server/locale';

export default async function RegisterPage() {
  const locale = await resolveLocale();
  const dict = getDictionary(locale);
  return (
    <>
      <AuthForm mode="register" locale={locale} />
      <p className="auth-switch">
        {dict.auth.alreadyHaveAccount} <Link href="/login">{dict.auth.signInLink}</Link>
      </p>
    </>
  );
}
