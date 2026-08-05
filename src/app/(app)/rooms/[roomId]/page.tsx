import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { LocaleSwitcher } from '@/components/locale-switcher';
import { RoomRail } from '@/components/schedule/room-rail';
import { TimeZoneBanner, WeekNavigation } from '@/components/schedule/week-navigation';
import { GridSkeleton, ScheduleErrorState, WeekGrid } from '@/components/schedule/week-grid';
import { TimezoneSync } from '@/components/timezone-sync';
import { minimumCapacitySchema } from '@/contracts/rooms';
import { nowUtc, officeWeek, parseIsoWeekKey, weekRange, type Locale } from '@/domain/time';
import { getDictionary, localizedRoomName } from '@/i18n';
import { requirePageUser } from '@/server/http/require-user';
import { resolveLocale } from '@/server/locale';
import { listRooms } from '@/server/services/rooms';
import { listRoomSchedule } from '@/server/services/schedule';
import { resolveUserTimeZone } from '@/server/timezone';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type RoomPageProps = {
  params: Promise<{ roomId: string }>;
  searchParams: Promise<{
    minCapacity?: string | string[];
    tz?: string | string[];
    week?: string | string[];
  }>;
};

/**
 * The grid is awaited by the page rather than streamed into a Suspense boundary of its own.
 * The boundary cost more than it bought: the schedule is one indexed range query, while a
 * `router.refresh()` after a mutation suspends on that boundary whenever its payload lands
 * after React has begun rendering — and a suspended refresh is never retried. The refreshed
 * grid then sat uncommitted until some unrelated render flushed it, measured at six seconds
 * after a create. The skeleton that matters, the one covering the time-zone bootstrap below,
 * never went through Suspense anyway.
 */
async function scheduleGrid({
  actor,
  room,
  days,
  userTimeZone,
  locale,
}: {
  actor: Awaited<ReturnType<typeof requirePageUser>>;
  room: Awaited<ReturnType<typeof listRooms>>[number];
  days: ReturnType<typeof officeWeek>;
  userTimeZone: string;
  locale: Locale;
}): Promise<ReactNode> {
  try {
    const schedule = await listRoomSchedule(actor, room.id, weekRange(days));
    return (
      <WeekGrid
        room={room}
        days={days}
        userTimeZone={userTimeZone}
        bookings={schedule.bookings}
        currentUserId={actor.id}
        locale={locale}
      />
    );
  } catch {
    return <ScheduleErrorState locale={locale} />;
  }
}

export default async function RoomPage({ params, searchParams }: RoomPageProps) {
  const actor = await requirePageUser();
  const { roomId } = await params;
  const query = await searchParams;
  const timeZone = await resolveUserTimeZone(query.tz);
  const locale = await resolveLocale();
  const dict = getDictionary(locale);
  const allRooms = await listRooms(actor);
  const activeRoom = allRooms.find((room) => room.id === roomId);
  if (activeRoom === undefined) notFound();

  const capacity = minimumCapacitySchema.safeParse(query.minCapacity);
  const minCapacity = capacity.success ? capacity.data : undefined;
  const visibleRooms =
    minCapacity === undefined ? allRooms : await listRooms(actor, { minCapacity });
  const requestedWeek = typeof query.week === 'string' ? parseIsoWeekKey(query.week) : null;
  const days = officeWeek(requestedWeek ?? nowUtc());

  return (
    <main className="schedule-page" key={timeZone ?? 'timezone-bootstrap'}>
      <TimezoneSync resolved={timeZone} />
      <section className="schedule-shell">
        <RoomRail
          rooms={visibleRooms}
          totalRooms={allRooms.length}
          activeRoomId={activeRoom.id}
          minCapacity={minCapacity}
          weekQuery={typeof query.week === 'string' ? query.week : undefined}
          tzQuery={typeof query.tz === 'string' ? query.tz : undefined}
          locale={locale}
        />
        <div className="schedule-main">
          <header className="schedule-heading">
            <div className="schedule-heading__info">
              <div className="schedule-heading__title">
                <h1>{localizedRoomName(activeRoom, locale)}</h1>
                <span className="tabular">
                  {dict.schedule.roomMeta(activeRoom.floor, activeRoom.capacity)}
                </span>
              </div>
              <TimeZoneBanner days={days} userTimeZone={timeZone} locale={locale} />
            </div>
            <div className="schedule-heading__actions">
              <LocaleSwitcher locale={locale} />
              <a className="text-button" href="/my-bookings">
                {dict.schedule.myBookings}
              </a>
              <WeekNavigation
                roomId={activeRoom.id}
                days={days}
                tzQuery={typeof query.tz === 'string' ? query.tz : undefined}
                minCapacity={minCapacity}
                locale={locale}
              />
            </div>
          </header>

          {timeZone === null ? (
            <GridSkeleton locale={locale} />
          ) : (
            await scheduleGrid({ actor, room: activeRoom, days, userTimeZone: timeZone, locale })
          )}
        </div>
      </section>
    </main>
  );
}
