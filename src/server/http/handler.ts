import 'server-only';

import type { z } from 'zod';

import { ApiError, errorResponse, fieldErrorsOf } from './errors';
import { assertSameOrigin } from './origin-check';

/**
 * The thin HTTP adapter of §2, in one place. A Route Handler wrapped in `route` is left with
 * parse, requireUser, service call — no business rules, and no error plumbing of its own.
 *
 * The origin check runs here rather than in the handlers, so a mutating endpoint cannot be
 * added without it. Everything this produces carries `Cache-Control: no-store`: these
 * responses are all derived from a session, so none of them may sit in a shared cache.
 */
export function route<Args extends unknown[]>(
  handler: (request: Request, ...args: Args) => Promise<Response>,
): (request: Request, ...args: Args) => Promise<Response> {
  return async (request, ...args) => {
    try {
      assertSameOrigin(request);
      const response = await handler(request, ...args);
      response.headers.set('Cache-Control', 'no-store');
      return response;
    } catch (error) {
      if (error instanceof ApiError) {
        return errorResponse(error);
      }
      // Anything else is a defect: it reaches the log in full and the client as one opaque
      // code, because an internal message is either useless or a disclosure.
      console.error('unhandled error in route handler', error);
      return errorResponse(new ApiError('INTERNAL_ERROR', 'Something went wrong on our side.'));
    }
  };
}

/**
 * Reads and validates a JSON body. Both a malformed body and a body that fails the schema
 * answer with VALIDATION_FAILED, since from the caller's side they are the same mistake.
 */
export async function parseJsonBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError('VALIDATION_FAILED', 'Request body must be JSON.', {
      form: 'must be a JSON object',
    });
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(
      'VALIDATION_FAILED',
      'Some fields need fixing.',
      fieldErrorsOf(parsed.error),
    );
  }
  return parsed.data;
}
