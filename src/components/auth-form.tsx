'use client';

import { useState, type FormEvent } from 'react';

import { errorEnvelopeSchema } from '@/contracts/error-codes';
import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';

type AuthMode = 'login' | 'register';

type AuthFormProps = {
  mode: AuthMode;
  locale: Locale;
  nextPath?: string;
};

export function AuthForm({ mode, locale, nextPath = '/dashboard' }: AuthFormProps) {
  const dict = getDictionary(locale);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const copy = dict.auth[mode];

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
          setError(dict.auth.genericError);
          return;
        }
        setError(dict.errors[parsed.data.error.code]);
        setFieldErrors(parsed.data.error.fieldErrors ?? {});
        return;
      }

      window.location.assign(nextPath);
    } catch {
      setError(dict.auth.unreachable);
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
          {dict.auth.name}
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
        {dict.auth.email}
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
        {dict.auth.password}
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
