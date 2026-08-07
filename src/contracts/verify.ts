import { z } from 'zod';

// The confirmation token travels in the body of POST /api/auth/verify rather than in its
// URL: the page carries it in `?token=`, but consuming it is a mutation, and a mutation
// that can be triggered by a link prefetch is a link that confirms itself.
export const verifyBodySchema = z.object({
  token: z.string({ error: 'is required' }).min(1, { error: 'is required' }),
});

export type VerifyBody = z.infer<typeof verifyBodySchema>;

/**
 * What the verification band needs in order to draw itself. `null` where there is nothing to
 * say — a confirmed reader, or `EMAIL_VERIFICATION=off` — and the band is then not rendered
 * at all: no placeholder and no reserved height.
 */
export interface VerificationBandState {
  readonly email: string;
  readonly verifyUrl: string;
}
