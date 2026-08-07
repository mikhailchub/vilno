import type { ReactNode } from 'react';

import { AppHeader } from '@/components/app-header';
import { MyBookingsPanel } from '@/components/my-bookings/panel';
import { MyBookingsErrorState, RowsSkeleton } from '@/components/my-bookings/states';
import { RoomRail } from '@/components/schedule/room-rail';
import { TimezoneSync } from '@/components/timezone-sync';
import { MY_BOOKINGS_PAGE_SIZE_DEFAULT } from '@/contracts/limits';
import { MY_BOOKINGS_SCOPES, type MyBookingsScope } from '@/contracts/my-bookings';
import { minimumCapacitySchema } from '@/contracts/rooms';
import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';
import { requirePageUser } from '@/server/http/require-user';
import { resolveLocale } from '@/server/locale';
import { listMyBookings } from '@/server/services/bookings';
import { notificationPanelState } from '@/server/services/notifications';
import { listRooms } from '@/server/services/rooms';
import { verificationBandState } from '@/server/services/verification';
import { resolveUserTimeZone } from '@/server/timezone';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type MyBookingsPageProps = {
  searchParams: Promise<{
    minCapacity?: string | string[];
    tab?: string | string[];
    tz?: string | string[];
  }>;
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
  locale,
}: {
  actor: Actor;
  scope: MyBookingsScope;
  userTimeZone: string;
  locale: Locale;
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
          roomNameEn: item.roomNameEn,
          roomNameUk: item.roomNameUk,
          title: item.title,
          startAt: item.startAt.toISOString(),
          endAt: item.endAt.toISOString(),
          series: item.series,
        }))}
        initialCursor={page.nextCursor}
        locale={locale}
      />
    );
  } catch {
    return <MyBookingsErrorState locale={locale} />;
  }
}

export default async function MyBookingsPage({ searchParams }: MyBookingsPageProps) {
  const actor = await requirePageUser();
  const query = await searchParams;
  const scope = parseScope(query.tab);
  const timeZone = await resolveUserTimeZone(query.tz);
  const locale = await resolveLocale();
  const dict = getDictionary(locale);

  // The same shell as the schedule, so this stops being a second application (§9.2, D5): the
  // rail is the same list of rooms, and every room in it is one click from here.
  const capacity = minimumCapacitySchema.safeParse(query.minCapacity);
  const minCapacity = capacity.success ? capacity.data : undefined;
  const allRooms = await listRooms(actor);
  const visibleRooms =
    minCapacity === undefined ? allRooms : await listRooms(actor, { minCapacity });

  return (
    <main className="app-page" key={timeZone ?? 'timezone-bootstrap'}>
      <TimezoneSync resolved={timeZone} />
      <AppHeader
        locale={locale}
        userName={actor.name}
        active="my-bookings"
        notifications={await notificationPanelState(actor)}
        userTimeZone={timeZone}
        verification={await verificationBandState(actor)}
      />
      <section className="app-shell">
        <RoomRail
          rooms={visibleRooms}
          totalRooms={allRooms.length}
          minCapacity={minCapacity}
          tzQuery={typeof query.tz === 'string' ? query.tz : undefined}
          filterPath="/my-bookings"
          filterParams={{ tab: scope }}
          locale={locale}
        />
        <div className="app-main">
          <header className="page-band">
            <div className="page-band__info">
              <p className="eyebrow">{dict.myBookings.eyebrow}</p>
              <div className="page-band__title">
                <h1>{dict.myBookings.title}</h1>
              </div>
            </div>
          </header>

          <div className="my-bookings-body">
            <nav className="tabs tabs--underlined" aria-label={dict.myBookings.tabsLabel}>
              {MY_BOOKINGS_SCOPES.map((candidate) => (
                <a
                  key={candidate}
                  className={`tab${candidate === scope ? ' tab--active' : ''}`}
                  href={`/my-bookings?tab=${candidate}`}
                  aria-current={candidate === scope ? 'page' : undefined}
                >
                  {dict.myBookings.tabLabel(candidate)}
                </a>
              ))}
            </nav>

            {timeZone === null ? (
              <RowsSkeleton locale={locale} />
            ) : (
              await myBookingsList({ actor, scope, userTimeZone: timeZone, locale })
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
