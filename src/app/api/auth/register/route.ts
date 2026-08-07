import { registerBodySchema } from '@/contracts/auth';
import { parseJsonBody, route } from '@/server/http/handler';
import { register, toPublicUser } from '@/server/services/auth';
import { verificationLinkFor } from '@/server/services/verification';
import { startSession } from '@/server/session';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Registration signs the new account in immediately: sending someone who just typed their
// password to a login form to type it again is the dead end §9.3 forbids.
//
// `verifyUrl` comes back with it while EMAIL_VERIFICATION=dev, so a caller that is not a
// browser — the API suite, curl — has the confirmation link without reading a log. The
// browser does not need it: the band on the next screen is already showing the same link.
export const POST = route(async (request) => {
  const body = await parseJsonBody(request, registerBodySchema);
  const user = await register(body);
  await startSession(user.id);
  const verifyUrl = await verificationLinkFor(user);
  return Response.json(
    { user: toPublicUser(user), ...(verifyUrl === null ? {} : { verifyUrl }) },
    { status: 201 },
  );
});
