import { route } from '@/server/http/handler';
import { requireUser } from '@/server/http/require-user';
import { listRooms } from '@/server/services/rooms';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const GET = route(async () => {
  const actor = await requireUser();
  return Response.json({ rooms: await listRooms(actor) });
});
