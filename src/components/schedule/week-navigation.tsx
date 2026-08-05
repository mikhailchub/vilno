import {
  addOfficeDays,
  formatWeekRange,
  isoWeekKey,
  nowUtc,
  officeDateOf,
  officeMinuteOf,
  OFFICE_TZ,
  WORK_START_MIN,
  weekHasOffsetSplit,
  zoneOffsetLabel,
  type Locale,
  type OfficeDate,
} from '@/domain/time';
import { getDictionary } from '@/i18n';

type WeekNavigationProps = {
  roomId: string;
  days: readonly OfficeDate[];
  tzQuery?: string;
  minCapacity?: number;
  locale: Locale;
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

export function WeekNavigation({
  roomId,
  days,
  tzQuery,
  minCapacity,
  locale,
}: WeekNavigationProps) {
  const dict = getDictionary(locale);
  const first = days[0];
  const last = days.at(-1);
  if (first === undefined || last === undefined) return null;

  const week = isoWeekKey(first);
  const todayWeek = isoWeekKey(officeDateOf(nowUtc()));
  const range = formatWeekRange(weekStartInstant(first), weekStartInstant(last), OFFICE_TZ, locale);
  const baseQuery = { tzQuery, minCapacity };

  return (
    <div className="week-controls">
      <nav className="week-navigation" aria-label={dict.schedule.calendarNavigation}>
        <a
          className="icon-button"
          href={roomWeekHref(roomId, isoWeekKey(addOfficeDays(first, -7)), baseQuery)}
          aria-label={dict.schedule.previousWeek}
        >
          ‹
        </a>
        <span className="week-navigation__label tabular">
          {dict.schedule.weekLabel(week.slice(5), range)}
        </span>
        <a
          className="icon-button"
          href={roomWeekHref(roomId, isoWeekKey(addOfficeDays(first, 7)), baseQuery)}
          aria-label={dict.schedule.nextWeek}
        >
          ›
        </a>
        <a
          className="week-navigation__today"
          href={roomWeekHref(roomId, null, baseQuery)}
          aria-current={week === todayWeek ? 'date' : undefined}
        >
          {dict.schedule.thisWeek}
        </a>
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
  locale,
}: {
  days: readonly OfficeDate[];
  userTimeZone: string | null;
  locale: Locale;
}) {
  const dict = getDictionary(locale);
  if (userTimeZone === null) {
    return (
      <p className="timezone-banner timezone-banner--pending" data-timezone-state="bootstrap">
        {dict.schedule.detectingTimeZone}
      </p>
    );
  }

  const first = days[0];
  if (first === undefined) return null;
  const instant = weekStartInstant(first);
  const split = weekHasOffsetSplit(days, userTimeZone);
  return (
    <p className="timezone-banner" data-timezone-state="resolved">
      {dict.schedule.timesIn}{' '}
      <strong className="tabular">
        {userTimeZone} ({zoneOffsetLabel(instant, userTimeZone)})
      </strong>{' '}
      · {dict.schedule.officeHours}{' '}
      <strong className="tabular">
        {OFFICE_TZ} ({zoneOffsetLabel(instant, OFFICE_TZ)})
      </strong>
      {split ? (
        <span className="timezone-banner__warning"> {dict.schedule.offsetChanges}</span>
      ) : null}
    </p>
  );
}
