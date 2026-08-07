import type { ReactNode } from 'react';

import { ToastProvider } from '@/components/ui/toast';
import { getDictionary } from '@/i18n';
import { requirePageUser } from '@/server/http/require-user';
import { resolveLocale } from '@/server/locale';

// Every page in this group is behind a session, guarded once here rather than page by page
// (§8). Explicitly dynamic: the guard reads a cookie, and nothing under it may be
// prerendered or cached between users (§2.2).
export const dynamic = 'force-dynamic';
export const revalidate = 0;

// The toast queue is one per screen and belongs here rather than to whichever component is
// mutating: the verification band, the booking dialog and the bookings list can all speak on
// the same page, and a queue each would put three fixed viewports in the same corner.
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requirePageUser();
  const locale = await resolveLocale();
  return (
    <ToastProvider dismissLabel={getDictionary(locale).booking.dismiss}>{children}</ToastProvider>
  );
}
