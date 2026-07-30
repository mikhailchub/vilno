import 'server-only';

import { z } from 'zod';

// COOKIE_SECURE is an explicit flag rather than NODE_ENV === 'production': the documented
// docker path serves plain http://localhost:3000, where a secure cookie would silently
// break login.
const boolFlag = z.enum(['true', 'false']).transform((value) => value === 'true');

function isIanaTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const schema = z.object({
  DATABASE_URL: z
    .string({ error: 'is required' })
    .refine(
      (value) => value.startsWith('postgres://') || value.startsWith('postgresql://'),
      'must be a postgres:// connection URL',
    ),
  SESSION_SECRET: z.string({ error: 'is required' }).superRefine((value, ctx) => {
    if (value.length < 32) {
      ctx.addIssue({
        code: 'custom',
        message: `must be at least 32 characters, got ${value.length}`,
      });
    }
  }),
  COOKIE_SECURE: boolFlag,
  OFFICE_TZ: z.string({ error: 'is required' }).superRefine((value, ctx) => {
    if (!isIanaTimeZone(value)) {
      ctx.addIssue({
        code: 'custom',
        message: `must be a valid IANA time zone, got "${value}"`,
      });
    }
  }),
  NOTIFY_BEFORE_MINUTES: z.coerce.number().int().positive(),
  EMAIL_VERIFICATION: z.enum(['dev', 'off']),
  DEFAULT_LOCALE: z.enum(['en', 'uk']),
});

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map(
      (issue) => `  - ${issue.path.join('.')} ${issue.message}`,
    );
    throw new Error(`Invalid environment:\n${lines.join('\n')}`);
  }
  return parsed.data;
}

let cached: Env | undefined;

// Called once from instrumentation at server start. Exits instead of throwing so a
// misconfigured container dies with the offending variable named, not with a stack trace.
export function env(): Env {
  if (!cached) {
    try {
      cached = parseEnv(process.env);
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    }
  }
  return cached;
}
