import { redirect } from 'next/navigation';

import { AppHeader } from '@/components/app-header';
import { getDictionary } from '@/i18n';
import { requirePageUser } from '@/server/http/require-user';
import { resolveLocale } from '@/server/locale';
import { notificationPanelState } from '@/server/services/notifications';
import { listRooms } from '@/server/services/rooms';
import { verificationBandState } from '@/server/services/verification';
import { resolveUserTimeZone } from '@/server/timezone';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type DashboardPageProps = {
  searchParams: Promise<{ tz?: string | string[]; verified?: string | string[] }>;
};

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const actor = await requirePageUser();
  const rooms = await listRooms(actor);
  const firstRoom = rooms[0];
  if (firstRoom !== undefined) {
    // This is a signpost, not a screen, so anything a caller put on it travels on: `tz` is a
    // reviewer's zone override and `verified` is a toast that has not been shown yet.
    const query = await searchParams;
    const params = new URLSearchParams();
    if (typeof query.tz === 'string') params.set('tz', query.tz);
    if (typeof query.verified === 'string') params.set('verified', query.verified);
    const search = params.toString();
    redirect(`/rooms/${firstRoom.id}${search === '' ? '' : `?${search}`}`);
  }

  // Reached only when the office has no rooms at all. It is still an authenticated screen,
  // so it still says who is signed in and still offers the way out (§9.2, D17).
  const locale = await resolveLocale();
  const dict = getDictionary(locale);
  return (
    <>
      <AppHeader
        locale={locale}
        userName={actor.name}
        active="schedule"
        notifications={await notificationPanelState(actor)}
        userTimeZone={await resolveUserTimeZone((await searchParams).tz)}
        verification={await verificationBandState(actor)}
      />
      <main className="dashboard-shell">
        <p className="eyebrow">{dict.schedule.roomsUnavailable}</p>
        <h1>{dict.schedule.noConfiguredRooms}</h1>
      </main>
    </>
  );
}
