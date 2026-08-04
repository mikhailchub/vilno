import { createBookingBodySchema } from '@/contracts/booking';
import { parseJsonBody, route } from '@/server/http/handler';
import { requireUser } from '@/server/http/require-user';
import { createBooking } from '@/server/services/bookings';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const POST = route(async (request) => {
  const actor = await requireUser();
  const input = await parseJsonBody(request, createBookingBodySchema);

  return Response.json({ booking: await createBooking(actor, input) }, { status: 201 });
});
