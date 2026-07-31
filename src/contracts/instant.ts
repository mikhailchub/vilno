import { z } from 'zod';

import { parseIsoInstant } from '@/domain/time';

// Instants travel over the wire as strict ISO-8601 strings with an explicit offset and
// become Dates right here at the parse boundary. The server never trusts a client clock:
// what happens to the parsed instant is checked against nowUtc() downstream (§6.5).
export const isoInstantSchema = z.string().transform((value, ctx) => {
  const instant = parseIsoInstant(value);
  if (instant === null) {
    ctx.addIssue({ code: 'custom', message: 'must be an ISO-8601 instant with an offset' });
    return z.NEVER;
  }
  return instant;
});
