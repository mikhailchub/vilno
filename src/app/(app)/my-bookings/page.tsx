import type { ReactNode } from 'react';

import { myBookingsCopy } from '@/components/my-bookings/copy';
import { MyBookingsPanel } from '@/components/my-bookings/panel';
import { MyBookingsErrorState, RowsSkeleton } from '@/components/my-bookings/states';
import { TimezoneSync } from '@/components/timezone-sync';
import { MY_BOOKINGS_PAGE_SIZE_DEFAULT } from '@/contracts/limits';
import { MY_BOOKINGS_SCOPES, type MyBookingsScope } from '@/contracts/my-bookings';
import { requirePageUser } from '@/server/http/require-user';
import { listMyBookings } from '@/server/services/bookings';
import { resolveUserTimeZone } from '@/server/timezone';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type MyBookingsPageProps = {
  searchParams: Promise<{ tab?: string | string[]; tz?: string | string[] }>;
};

function parseScope(value: string | string[] | undefined): MyBookingsScope {
  return typeof value === 'string' && (MY_BOOKINGS_SCOPES as readonly string[]).includes(value)
    ? (value as MyBookingsScope)
    : 'upcoming';
}

type Actor = Awaited<ReturnType<typeof requirePageUser>>;

async function myBookingsList({
  actor,
  scope,
  userTimeZone,
}: {
  actor: Actor;
  scope: MyBookingsScope;
  userTimeZone: string;
}): Promise<ReactNode> {
  try {
    const page = await listMyBookings(actor, { scope, limit: MY_BOOKINGS_PAGE_SIZE_DEFAULT });
    return (
      <MyBookingsPanel
        scope={scope}
        userTimeZone={userTimeZone}
        initialItems={page.items.map((item) => ({
          id: item.id,
          roomId: item.roomId,
          roomName: item.roomName,
          title: item.title,
          startAt: item.startAt.toISOString(),
          endAt: item.endAt.toISOString(),
        }))}
        initialCursor={page.nextCursor}
      />
    );
  } catch {
    return <MyBookingsErrorState />;
  }
}

export default async function MyBookingsPage({ searchParams }: MyBookingsPageProps) {
  const actor = await requirePageUser();
  const query = await searchParams;
  const scope = parseScope(query.tab);
  const timeZone = await resolveUserTimeZone(query.tz);

  return (
    <main className="my-bookings-page" key={timeZone ?? 'timezone-bootstrap'}>
      <TimezoneSync resolved={timeZone} />

      <header className="my-bookings-heading">
        <div>
          <p className="eyebrow">{myBookingsCopy.eyebrow}</p>
          <h1>{myBookingsCopy.title}</h1>
        </div>
        <a className="ghost-button" href="/dashboard">
          {myBookingsCopy.backToSchedule}
        </a>
      </header>

      <nav className="my-bookings-tabs" aria-label={myBookingsCopy.tabsLabel}>
        {MY_BOOKINGS_SCOPES.map((candidate) => (
          <a
            key={candidate}
            className={`my-bookings-tab${candidate === scope ? ' my-bookings-tab--active' : ''}`}
            href={`/my-bookings?tab=${candidate}`}
            aria-current={candidate === scope ? 'page' : undefined}
          >
            {myBookingsCopy.tabLabel(candidate)}
          </a>
        ))}
      </nav>

      {timeZone === null ? (
        <RowsSkeleton />
      ) : (
        await myBookingsList({ actor, scope, userTimeZone: timeZone })
      )}
    </main>
  );
}
