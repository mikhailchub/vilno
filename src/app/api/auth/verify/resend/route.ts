import { route } from '@/server/http/handler';
import { requireUser } from '@/server/http/require-user';
import { resendVerification } from '@/server/services/verification';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Behind the session, because "send it again" is about the account asking, not about an
// address someone typed: without that, the endpoint would issue links for any address a
// stranger cared to name.
export const POST = route(async () => {
  const actor = await requireUser();
  return Response.json(await resendVerification(actor));
});
