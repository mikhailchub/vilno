import { z } from 'zod';

import { scheduleRangeQuerySchema } from '@/contracts/schedule';
import { ApiError, fieldErrorsOf } from '@/server/http/errors';
import { route } from '@/server/http/handler';
import { requireUser } from '@/server/http/require-user';
import { listRoomSchedule } from '@/server/services/schedule';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type RouteContext = { params: Promise<{ roomId: string }> };

export const GET = route(async (request, context: RouteContext) => {
  const actor = await requireUser();
  const { roomId } = await context.params;
  if (!z.uuid().safeParse(roomId).success) {
    throw new ApiError('ROOM_NOT_FOUND', 'The requested room does not exist.');
  }

  const search = new URL(request.url).searchParams;
  const parsed = scheduleRangeQuerySchema.safeParse({
    from: search.get('from') ?? undefined,
    to: search.get('to') ?? undefined,
  });
  if (!parsed.success) {
    throw new ApiError(
      'VALIDATION_FAILED',
      'The schedule range needs fixing.',
      fieldErrorsOf(parsed.error),
    );
  }

  return Response.json(await listRoomSchedule(actor, roomId, parsed.data));
});
