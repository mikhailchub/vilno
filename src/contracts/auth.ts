import { z } from 'zod';

import { normalizeEmail } from '@/domain/email';
import { isValidPassword } from '@/domain/password';

import {
  NAME_MAX_LENGTH,
  NAME_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from './limits';

// Normalisation runs before validation, so "  Ivan@X.com  " is accepted and stored as
// ivan@x.com — the single form the unique index and the users_email_norm CHECK agree on.
export const emailSchema = z
  .string({ error: 'is required' })
  .transform(normalizeEmail)
  .pipe(z.email({ error: 'must be an email address' }));

// Deliberately not trimmed: a leading or trailing space is a character of the password,
// and silently dropping it would lock the user out of an account they created with it.
export const passwordSchema = z.string({ error: 'is required' }).refine(isValidPassword, {
  error: `must be ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters`,
});

export const nameSchema = z
  .string({ error: 'is required' })
  .trim()
  .min(NAME_MIN_LENGTH, { error: 'is required' })
  .max(NAME_MAX_LENGTH, { error: `must be at most ${NAME_MAX_LENGTH} characters` });

export const registerBodySchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const loginBodySchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;

// The user as it travels to the browser: no password hash, ever. Instants are ISO strings
// on the wire, like everywhere else in the API.
export const publicUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  emailVerifiedAt: z.iso.datetime().nullable(),
});

export type PublicUser = z.infer<typeof publicUserSchema>;
