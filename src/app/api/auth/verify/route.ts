import { verifyBodySchema } from '@/contracts/verify';
import { parseJsonBody, route } from '@/server/http/handler';
import { toPublicUser } from '@/server/services/auth';
import { confirmEmail } from '@/server/services/verification';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Public (§8): the link has to work for someone who followed it in another browser, and the
// token is the credential. Confirming does not sign anyone in — a token in a URL is not a
// password — so a signed-out reader lands on the sign-in screen afterwards.
export const POST = route(async (request) => {
  const { token } = await parseJsonBody(request, verifyBodySchema);
  const user = await confirmEmail(token);
  return Response.json({ user: toPublicUser(user) });
});
