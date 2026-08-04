import Link from 'next/link';

import {
  addOfficeDays,
  formatInZone,
  isoWeekKey,
  nowUtc,
  officeDateOf,
  officeMinuteOf,
  OFFICE_TZ,
  WORK_START_MIN,
  weekHasOffsetSplit,
  zoneOffsetLabel,
  type OfficeDate,
} from '@/domain/time';

import { scheduleCopy } from './copy';

type WeekNavigationProps = {
  roomId: string;
  days: readonly OfficeDate[];
  tzQuery?: string;
  minCapacity?: number;
};

function roomWeekHref(
  roomId: string,
  week: string | null,
  query: { tzQuery?: string; minCapacity?: number },
): string {
  const search = new URLSearchParams();
  if (week !== null) search.set('week', week);
  if (query.tzQuery !== undefined) search.set('tz', query.tzQuery);
  if (query.minCapacity !== undefined) search.set('minCapacity', String(query.minCapacity));
  const encoded = search.toString();
  return `/rooms/${roomId}${encoded.length > 0 ? `?${encoded}` : ''}`;
}

export function WeekNavigation({ roomId, days, tzQuery, minCapacity }: WeekNavigationProps) {
  const first = days[0];
  const last = days.at(-1);
  if (first === undefined || last === undefined) return null;

  const week = isoWeekKey(first);
  const todayWeek = isoWeekKey(officeDateOf(nowUtc()));
  const rangeStart = formatInZone(weekStartInstant(first), OFFICE_TZ, 'en', 'date');
  const rangeEnd = formatInZone(weekStartInstant(last), OFFICE_TZ, 'en', 'date');
  const baseQuery = { tzQuery, minCapacity };

  return (
    <div className="week-controls">
      <nav className="week-navigation" aria-label={scheduleCopy.calendarNavigation}>
        <Link
          className="icon-button"
          href={roomWeekHref(roomId, isoWeekKey(addOfficeDays(first, -7)), baseQuery)}
          aria-label={scheduleCopy.previousWeek}
        >
          ‹
        </Link>
        <span className="week-navigation__label tabular">
          {scheduleCopy.weekLabel(week.slice(5), rangeStart, rangeEnd)}
        </span>
        <Link
          className="icon-button"
          href={roomWeekHref(roomId, isoWeekKey(addOfficeDays(first, 7)), baseQuery)}
          aria-label={scheduleCopy.nextWeek}
        >
          ›
        </Link>
        <Link
          className="week-navigation__today"
          href={roomWeekHref(roomId, null, baseQuery)}
          aria-current={week === todayWeek ? 'date' : undefined}
        >
          {scheduleCopy.thisWeek}
        </Link>
      </nav>
    </div>
  );
}

function weekStartInstant(date: OfficeDate): Date {
  return officeMinuteOf(date, WORK_START_MIN);
}

export function TimeZoneBanner({
  days,
  userTimeZone,
}: {
  days: readonly OfficeDate[];
  userTimeZone: string | null;
}) {
  if (userTimeZone === null) {
    return (
      <p className="timezone-banner timezone-banner--pending" data-timezone-state="bootstrap">
        {scheduleCopy.detectingTimeZone}
      </p>
    );
  }

  const first = days[0];
  if (first === undefined) return null;
  const instant = weekStartInstant(first);
  const split = weekHasOffsetSplit(days, userTimeZone);
  return (
    <p className="timezone-banner" data-timezone-state="resolved">
      {scheduleCopy.timesIn}{' '}
      <strong className="tabular">
        {userTimeZone} ({zoneOffsetLabel(instant, userTimeZone)})
      </strong>{' '}
      · {scheduleCopy.officeHours}{' '}
      <strong className="tabular">
        {OFFICE_TZ} ({zoneOffsetLabel(instant, OFFICE_TZ)})
      </strong>
      {split ? (
        <span className="timezone-banner__warning"> {scheduleCopy.offsetChanges}</span>
      ) : null}
    </p>
  );
}
