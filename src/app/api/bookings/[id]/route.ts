import { z } from 'zod';

import { cancelScopeSchema } from '@/contracts/booking';
import { ApiError } from '@/server/http/errors';
import { route } from '@/server/http/handler';
import { requireUser } from '@/server/http/require-user';
import { cancelBooking } from '@/server/services/bookings';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type RouteContext = { params: Promise<{ id: string }> };

export const DELETE = route(async (request, context: RouteContext) => {
  const actor = await requireUser();
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    throw new ApiError('BOOKING_NOT_FOUND', 'That booking no longer exists.');
  }

  // An unreadable scope is the narrow one rather than a 400: `?scope=everything` is not a
  // request to cancel more than was asked for, and the default is the reversible act.
  const scope = cancelScopeSchema
    .catch('occurrence')
    .parse(new URL(request.url).searchParams.get('scope') ?? undefined);

  await cancelBooking(actor, id, scope);
  return new Response(null, { status: 204 });
});
