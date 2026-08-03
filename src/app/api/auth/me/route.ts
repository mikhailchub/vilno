import { route } from '@/server/http/handler';
import { requireUser } from '@/server/http/require-user';
import { toPublicUser } from '@/server/services/auth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const GET = route(async () => {
  const user = await requireUser();
  return Response.json({ user: toPublicUser(user) });
});
