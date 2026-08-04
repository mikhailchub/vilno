import Link from 'next/link';

import { AuthForm } from '@/components/auth-form';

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
  return (
    <>
      <AuthForm mode="login" nextPath={nextPath} />
      <p className="auth-switch">
        New to Vilno? <Link href="/register">Create an account</Link>
      </p>
    </>
  );
}
