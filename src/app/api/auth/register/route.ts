import { registerBodySchema } from '@/contracts/auth';
import { parseJsonBody, route } from '@/server/http/handler';
import { register, toPublicUser } from '@/server/services/auth';
import { startSession } from '@/server/session';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Registration signs the new account in immediately: sending someone who just typed their
// password to a login form to type it again is the dead end §9.3 forbids.
export const POST = route(async (request) => {
  const body = await parseJsonBody(request, registerBodySchema);
  const user = await register(body);
  await startSession(user.id);
  return Response.json({ user: toPublicUser(user) }, { status: 201 });
});
