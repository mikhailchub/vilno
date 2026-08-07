import { z } from 'zod';

import { ApiError } from '@/server/http/errors';
import { route } from '@/server/http/handler';
import { requireUser } from '@/server/http/require-user';
import { markNotificationRead } from '@/server/services/notifications';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type RouteContext = { params: Promise<{ id: string }> };

export const POST = route(async (_request, context: RouteContext) => {
  const actor = await requireUser();
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    throw new ApiError('NOTIFICATION_NOT_FOUND', 'That notification is no longer there.');
  }

  await markNotificationRead(actor, id);
  return new Response(null, { status: 204 });
});
