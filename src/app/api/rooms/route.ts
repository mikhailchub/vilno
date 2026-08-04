import { roomsQuerySchema } from '@/contracts/rooms';
import { ApiError, fieldErrorsOf } from '@/server/http/errors';
import { route } from '@/server/http/handler';
import { requireUser } from '@/server/http/require-user';
import { listRooms } from '@/server/services/rooms';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const GET = route(async (request) => {
  const actor = await requireUser();
  const parsed = roomsQuerySchema.safeParse({
    minCapacity: new URL(request.url).searchParams.get('minCapacity') ?? undefined,
  });
  if (!parsed.success) {
    throw new ApiError(
      'VALIDATION_FAILED',
      'The room filter needs fixing.',
      fieldErrorsOf(parsed.error),
    );
  }
  return Response.json({ rooms: await listRooms(actor, parsed.data) });
});
