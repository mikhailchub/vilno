import { route } from '@/server/http/handler';
import { requireUser } from '@/server/http/require-user';
import { pollNotifications } from '@/server/services/notifications';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// POST, although the caller is only asking a question: the answer is computed by writing the
// rows it finds, and §8 keeps GET safe for exactly this reason — a prefetch, a cache warm-up
// or a crawler must not be able to create a notification.
export const POST = route(async () => {
  const actor = await requireUser();
  return Response.json(await pollNotifications(actor));
});
