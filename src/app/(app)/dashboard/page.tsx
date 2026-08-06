import { redirect } from 'next/navigation';

import { AppHeader } from '@/components/app-header';
import { getDictionary } from '@/i18n';
import { requirePageUser } from '@/server/http/require-user';
import { resolveLocale } from '@/server/locale';
import { listRooms } from '@/server/services/rooms';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type DashboardPageProps = {
  searchParams: Promise<{ tz?: string | string[] }>;
};

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const actor = await requirePageUser();
  const rooms = await listRooms(actor);
  const firstRoom = rooms[0];
  if (firstRoom !== undefined) {
    const timeZone = (await searchParams).tz;
    const query = typeof timeZone === 'string' ? `?tz=${encodeURIComponent(timeZone)}` : '';
    redirect(`/rooms/${firstRoom.id}${query}`);
  }

  // Reached only when the office has no rooms at all. It is still an authenticated screen,
  // so it still says who is signed in and still offers the way out (§9.2, D17).
  const locale = await resolveLocale();
  const dict = getDictionary(locale);
  return (
    <>
      <AppHeader locale={locale} userName={actor.name} active="schedule" />
      <main className="dashboard-shell">
        <p className="eyebrow">{dict.schedule.roomsUnavailable}</p>
        <h1>{dict.schedule.noConfiguredRooms}</h1>
      </main>
    </>
  );
}
