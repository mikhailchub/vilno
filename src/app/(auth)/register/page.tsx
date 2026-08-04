import Link from 'next/link';

import { AuthForm } from '@/components/auth-form';

export default function RegisterPage() {
  return (
    <>
      <AuthForm mode="register" />
      <p className="auth-switch">
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </>
  );
}
