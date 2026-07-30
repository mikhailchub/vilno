// Target of the container healthcheck, so `docker compose up -d --build --wait` can
// report readiness itself. Deliberately does not touch the database: compose ordering
// already guarantees migrations finished before web starts, and this only has to answer
// "the process is serving".
export const dynamic = 'force-dynamic';

export function GET(): Response {
  return Response.json({ status: 'ok' });
}
