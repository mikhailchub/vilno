import Link from 'next/link';

import { AuthForm } from '@/components/auth-form';
import { getDictionary } from '@/i18n';
import { resolveLocale } from '@/server/locale';

type LoginPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

function safeNextPath(value: string | string[] | undefined): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) {
    return '/dashboard';
  }
  return value;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const nextPath = safeNextPath((await searchParams).next);
  const locale = await resolveLocale();
  const dict = getDictionary(locale);
  return (
    <>
      <AuthForm mode="login" locale={locale} nextPath={nextPath} />
      <p className="auth-switch">
        {dict.auth.newToVilno} <Link href="/register">{dict.auth.createAccountLink}</Link>
      </p>
    </>
  );
}
