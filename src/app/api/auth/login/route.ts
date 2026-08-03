import { loginBodySchema } from '@/contracts/auth';
import { parseJsonBody, route } from '@/server/http/handler';
import { login, toPublicUser } from '@/server/services/auth';
import { startSession } from '@/server/session';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const POST = route(async (request) => {
  const body = await parseJsonBody(request, loginBodySchema);
  const user = await login(body);
  await startSession(user.id);
  return Response.json({ user: toPublicUser(user) });
});
