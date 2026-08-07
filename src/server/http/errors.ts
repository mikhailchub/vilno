import 'server-only';

import type { z } from 'zod';

import { ERROR_STATUS, type ErrorCode, type ErrorConflict } from '@/contracts/error-codes';

/**
 * The one error a service or an adapter throws. It carries a code from the closed contract
 * list (§8), not a transport detail: the status comes from ERROR_STATUS, and the client
 * reads `code` alone. `message` exists for curl and logs and is never parsed.
 */
export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly fieldErrors: Record<string, string> | undefined;
  /**
   * How long the caller must wait, for the codes where that is part of the answer. It leaves
   * as the `Retry-After` header rather than as a field of the envelope: a rate limit is a
   * transport fact with a standard place to live, and a countdown the client invented for
   * itself would drift away from the one the server is keeping.
   */
  readonly retryAfterSeconds: number | undefined;
  /**
   * The dates the refusal is about, for a request that covered several of them. A series is
   * accepted or refused whole (§7), so its refusal is a list rather than a field.
   */
  readonly conflicts: readonly ErrorConflict[] | undefined;

  constructor(
    code: ErrorCode,
    message: string,
    fieldErrors?: Record<string, string>,
    retryAfterSeconds?: number,
    conflicts?: readonly ErrorConflict[],
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.retryAfterSeconds = retryAfterSeconds;
    this.conflicts = conflicts;
  }

  get status(): number {
    return ERROR_STATUS[this.code];
  }
}

/**
 * Flattens a zod failure into the `fieldErrors` map of the envelope: one message per field,
 * the first one, because a form shows one message under an input.
 */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.join('.');
    const key = path === '' ? 'form' : path;
    fields[key] ??= issue.message;
  }
  return fields;
}

/**
 * Builds the single error envelope (§8). `no-store` is unconditional: every response that
 * depends on a session must be uncacheable, and an error is no exception.
 */
export function errorResponse(error: ApiError): Response {
  const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
  if (error.retryAfterSeconds !== undefined) {
    headers['Retry-After'] = String(error.retryAfterSeconds);
  }
  return Response.json(
    {
      error: {
        code: error.code,
        message: error.message,
        ...(error.fieldErrors === undefined ? {} : { fieldErrors: error.fieldErrors }),
        ...(error.conflicts === undefined ? {} : { conflicts: error.conflicts }),
      },
    },
    { status: error.status, headers },
  );
}
