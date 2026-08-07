import { createSeriesBodySchema } from '@/contracts/series';
import { parseJsonBody, route } from '@/server/http/handler';
import { requireUser } from '@/server/http/require-user';
import { createSeries } from '@/server/services/series';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const POST = route(async (request) => {
  const actor = await requireUser();
  const input = await parseJsonBody(request, createSeriesBodySchema);

  return Response.json(await createSeries(actor, input), { status: 201 });
});
