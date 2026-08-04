'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { errorEnvelopeSchema } from '@/contracts/error-codes';

type AuthMode = 'login' | 'register';

type AuthFormProps = {
  mode: AuthMode;
  nextPath?: string;
};

const COPY = {
  login: {
    eyebrow: 'Welcome back',
    title: 'Sign in to Vilno',
    submit: 'Sign in',
    pending: 'Signing in…',
  },
  register: {
    eyebrow: 'Make space for good work',
    title: 'Create your account',
    submit: 'Create account',
    pending: 'Creating account…',
  },
} as const;

export function AuthForm({ mode, nextPath = '/dashboard' }: AuthFormProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const copy = COPY[mode];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setPending(true);

    const form = new FormData(event.currentTarget);
    const body = {
      ...(mode === 'register' ? { name: form.get('name') } : {}),
      email: form.get('email'),
      password: form.get('password'),
    };

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const parsed = errorEnvelopeSchema.safeParse(await response.json());
        if (!parsed.success) {
          setError('Something went wrong. Please try again.');
          return;
        }
        setError(parsed.data.error.message);
        setFieldErrors(parsed.data.error.fieldErrors ?? {});
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch {
      setError('Vilno could not be reached. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <p className="eyebrow">{copy.eyebrow}</p>
      <h1>{copy.title}</h1>

      {mode === 'register' ? (
        <label>
          Name
          <input
            name="name"
            type="text"
            autoComplete="name"
            minLength={1}
            maxLength={100}
            required
            aria-describedby={fieldErrors.name ? 'name-error' : undefined}
          />
          {fieldErrors.name ? (
            <span className="field-error" id="name-error">
              {fieldErrors.name}
            </span>
          ) : null}
        </label>
      ) : null}

      <label>
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-describedby={fieldErrors.email ? 'email-error' : undefined}
        />
        {fieldErrors.email ? (
          <span className="field-error" id="email-error">
            {fieldErrors.email}
          </span>
        ) : null}
      </label>

      <label>
        Password
        <input
          name="password"
          type="password"
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          minLength={8}
          maxLength={72}
          required
          aria-describedby={fieldErrors.password ? 'password-error' : undefined}
        />
        {fieldErrors.password ? (
          <span className="field-error" id="password-error">
            {fieldErrors.password}
          </span>
        ) : null}
      </label>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <button type="submit" disabled={pending}>
        {pending ? copy.pending : copy.submit}
      </button>
    </form>
  );
}
