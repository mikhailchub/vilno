import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { AppHeader } from '@/components/app-header';
import { ConfirmedToast } from '@/components/verify/confirmed-toast';
import { RoomRail } from '@/components/schedule/room-rail';
import { ScheduleView } from '@/components/schedule/schedule-view';
import {
  officeDayLabels,
  TimeZoneBanner,
  WeekNavigation,
} from '@/components/schedule/week-navigation';
import { GridSkeleton, ScheduleErrorState, WeekGrid } from '@/components/schedule/week-grid';
import { TimezoneSync } from '@/components/timezone-sync';
import { minimumCapacitySchema } from '@/contracts/rooms';
import {
  nowUtc,
  officeDateOf,
  officeWeek,
  parseIsoWeekKey,
  weekRange,
  type Locale,
} from '@/domain/time';
import { getDictionary, localizedRoomName } from '@/i18n';
import { requirePageUser } from '@/server/http/require-user';
import { resolveLocale } from '@/server/locale';
import { notificationPanelState } from '@/server/services/notifications';
import { listRooms } from '@/server/services/rooms';
import { listRoomSchedule } from '@/server/services/schedule';
import { verificationBandState } from '@/server/services/verification';
import { resolveUserTimeZone } from '@/server/timezone';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type RoomPageProps = {
  params: Promise<{ roomId: string }>;
  searchParams: Promise<{
    minCapacity?: string | string[];
    tz?: string | string[];
    verified?: string | string[];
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
  emailUnconfirmed,
}: {
  actor: Awaited<ReturnType<typeof requirePageUser>>;
  room: Awaited<ReturnType<typeof listRooms>>[number];
  days: ReturnType<typeof officeWeek>;
  userTimeZone: string;
  locale: Locale;
  emailUnconfirmed: boolean;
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
        emailUnconfirmed={emailUnconfirmed}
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
  const verification = await verificationBandState(actor);
  const requestedWeek = typeof query.week === 'string' ? parseIsoWeekKey(query.week) : null;
  const days = officeWeek(requestedWeek ?? nowUtc());
  const weekQuery = typeof query.week === 'string' ? query.week : undefined;
  const tzQuery = typeof query.tz === 'string' ? query.tz : undefined;

  // Which column the day stepper opens on: today when the viewed week holds it, and the
  // week's own Monday otherwise. Both are office dates, decided here rather than by a
  // browser clock (§6.1).
  const todayIndex = days.indexOf(officeDateOf(nowUtc()));

  return (
    <main className="app-page" key={timeZone ?? 'timezone-bootstrap'}>
      <TimezoneSync resolved={timeZone} />
      {query.verified === '1' ? <ConfirmedToast locale={locale} /> : null}
      <AppHeader
        locale={locale}
        userName={actor.name}
        active="schedule"
        notifications={await notificationPanelState(actor)}
        userTimeZone={timeZone}
        scheduleHref={`/rooms/${activeRoom.id}`}
        verification={verification}
      />
      <section className="app-shell">
        <RoomRail
          rooms={visibleRooms}
          totalRooms={allRooms.length}
          activeRoomId={activeRoom.id}
          minCapacity={minCapacity}
          weekQuery={weekQuery}
          tzQuery={tzQuery}
          filterPath={`/rooms/${activeRoom.id}`}
          locale={locale}
        />
        <div className="app-main">
          <ScheduleView
            dayLabels={officeDayLabels(days, locale)}
            initialDayIndex={todayIndex >= 0 ? todayIndex : 0}
            locale={locale}
            info={
              <>
                <div className="page-band__title">
                  <h1>{localizedRoomName(activeRoom, locale)}</h1>
                  <span className="tabular">
                    {dict.schedule.roomMeta(activeRoom.floor, activeRoom.capacity)}
                  </span>
                </div>
                <TimeZoneBanner days={days} userTimeZone={timeZone} locale={locale} />
              </>
            }
            weekNavigation={
              <WeekNavigation
                roomId={activeRoom.id}
                days={days}
                tzQuery={tzQuery}
                minCapacity={minCapacity}
                locale={locale}
              />
            }
          >
            {timeZone === null ? (
              <GridSkeleton locale={locale} />
            ) : (
              await scheduleGrid({
                actor,
                room: activeRoom,
                days,
                userTimeZone: timeZone,
                locale,
                emailUnconfirmed: verification !== null,
              })
            )}
          </ScheduleView>
        </div>
      </section>
    </main>
  );
}
