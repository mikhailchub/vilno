import { myBookingsQuerySchema } from '@/contracts/my-bookings';
import { ApiError, fieldErrorsOf } from '@/server/http/errors';
import { route } from '@/server/http/handler';
import { requireUser } from '@/server/http/require-user';
import { listMyBookings } from '@/server/services/bookings';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const GET = route(async (request) => {
  const actor = await requireUser();
  const search = new URL(request.url).searchParams;
  const parsed = myBookingsQuerySchema.safeParse({
    scope: search.get('scope') ?? undefined,
    cursor: search.get('cursor') ?? undefined,
    limit: search.get('limit') ?? undefined,
  });
  if (!parsed.success) {
    throw new ApiError(
      'VALIDATION_FAILED',
      'The bookings query needs fixing.',
      fieldErrorsOf(parsed.error),
    );
  }

  return Response.json(await listMyBookings(actor, parsed.data));
});
