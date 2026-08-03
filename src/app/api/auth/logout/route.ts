import { route } from '@/server/http/handler';
import { endSession } from '@/server/session';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Always 204, session or not (§8): logging out of a session that already expired is the
// same outcome the caller asked for, and an error there would only be noise.
export const POST = route(async () => {
  await endSession();
  return new Response(null, { status: 204 });
});
