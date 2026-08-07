'use client';

import { useCallback, useMemo, useState } from 'react';

import {
  CancelBookingDialog,
  requestCancelBooking,
  type CancelTarget,
} from '@/components/booking/cancel-booking';
import { Icon } from '@/components/ui/icon';
import { useToasts } from '@/components/ui/toast';
import type { CancelScope } from '@/contracts/booking';
import { MY_BOOKINGS_PAGE_SIZE_DEFAULT } from '@/contracts/limits';
import {
  myBookingsPageSchema,
  type MyBookingSeries,
  type MyBookingsScope,
  type MyBookingSummaryWire,
} from '@/contracts/my-bookings';
import {
  formatInZone,
  isoWeekKey,
  officeDateOf,
  OFFICE_TZ,
  parseIsoInstant,
  toOfficeLocal,
  type Locale,
} from '@/domain/time';
import { getDictionary, localizedRoomName } from '@/i18n';

interface Row {
  readonly id: string;
  readonly roomId: string;
  readonly roomName: string;
  readonly title: string;
  readonly dayLabel: string;
  readonly monthLabel: string;
  readonly weekKey: string;
  readonly userTime: string;
  readonly series: MyBookingSeries | null;
  readonly cancelTarget: CancelTarget;
}

/**
 * Parses the wire instants into the labels the row and its cancel dialog need. Runs on both
 * the initial page (handed down from the server) and every "load more" page fetched in the
 * browser, so it stays a pure function rather than something computed twice in two places.
 */
function toRow(item: MyBookingSummaryWire, userTimeZone: string, locale: Locale): Row | null {
  const start = parseIsoInstant(item.startAt);
  const end = parseIsoInstant(item.endAt);
  if (start === null || end === null) return null;

  const dayName = getDictionary(locale).schedule.dayName(toOfficeLocal(start).weekday);
  const dayLabel = `${dayName} ${formatInZone(start, OFFICE_TZ, locale, 'numericDate')}`;
  const userStart = formatInZone(start, userTimeZone, locale, 'time');
  const userEnd = formatInZone(end, userTimeZone, locale, 'time');
  const roomName = localizedRoomName({ nameEn: item.roomNameEn, nameUk: item.roomNameUk }, locale);

  return {
    id: item.id,
    roomId: item.roomId,
    roomName,
    title: item.title,
    dayLabel,
    monthLabel: formatInZone(start, OFFICE_TZ, locale, 'monthYear'),
    weekKey: isoWeekKey(officeDateOf(start)),
    userTime: `${userStart}–${userEnd}`,
    series: item.series,
    cancelTarget: {
      id: item.id,
      title: item.title,
      roomName,
      dayLabel,
      userStart,
      userEnd,
      userTimeZone,
      officeStart: formatInZone(start, OFFICE_TZ, locale, 'time'),
      officeEnd: formatInZone(end, OFFICE_TZ, locale, 'time'),
      seriesFollowing: item.series?.following ?? 0,
    },
  };
}

/**
 * The series tag: the repeat glyph, and beside it the position of this occurrence in the
 * series it was created as (§18.3).
 *
 * A past row keeps the glyph and loses the fraction. The series it belonged to may since
 * have been cancelled from some Tuesday onwards, and "3 / 8" would then be a count of
 * bookings that no longer exist — a fraction that lies is worse than no fraction. The
 * accessible name says the same thing in words either way, so the glyph never carries it
 * alone.
 */
function SeriesTag({
  series,
  showPosition,
  locale,
}: {
  series: MyBookingSeries | null;
  showPosition: boolean;
  locale: Locale;
}) {
  if (series === null) return null;
  const dict = getDictionary(locale).myBookings;
  const position = showPosition ? series.position : null;

  return (
    <span
      className="series-tag tabular"
      // One thing, read as one thing: the glyph and the fraction beside it are a single
      // badge, and `role="img"` is what lets the label stand for both.
      role="img"
      aria-label={
        position === null ? dict.seriesMember : dict.seriesPosition(position, series.total)
      }
    >
      <Icon name="repeat" size={13} />
      {position === null ? null : (
        <span aria-hidden="true">
          {position} / {series.total}
        </span>
      )}
    </span>
  );
}

export function MyBookingsPanel({
  scope,
  userTimeZone,
  initialItems,
  initialCursor,
  locale,
}: {
  scope: MyBookingsScope;
  userTimeZone: string;
  initialItems: readonly MyBookingSummaryWire[];
  initialCursor: string | null;
  locale: Locale;
}) {
  const dict = getDictionary(locale);
  const { push } = useToasts();
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);
  // The whole row rather than only its cancel target: a series cancellation has to know
  // which of the loaded rows went with it, and that is a question about the series.
  const [cancelRow, setCancelRow] = useState<Row | null>(null);
  const [cancelPending, setCancelPending] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      items
        .map((item) => toRow(item, userTimeZone, locale))
        .filter((row): row is Row => row !== null),
    [items, userTimeZone, locale],
  );

  // Past bookings arrive newest first and stay in that order; grouping only puts a subhead
  // wherever the month changes, so ten rows read as two or three months rather than as a
  // wall of identical cards (§9.2, D23).
  const months = useMemo(() => {
    const groups: { label: string; rows: Row[] }[] = [];
    for (const row of rows) {
      const current = groups.at(-1);
      if (current !== undefined && current.label === row.monthLabel) current.rows.push(row);
      else groups.push({ label: row.monthLabel, rows: [row] });
    }
    return groups;
  }, [rows]);

  const loadMore = useCallback(async () => {
    if (cursor === null) return;
    setLoadingMore(true);
    setLoadMoreFailed(false);
    try {
      const search = new URLSearchParams({
        scope,
        cursor,
        limit: String(MY_BOOKINGS_PAGE_SIZE_DEFAULT),
      });
      const response = await fetch(`/api/me/bookings?${search}`);
      const parsed = myBookingsPageSchema.safeParse(await response.json().catch(() => null));
      if (!response.ok || !parsed.success) {
        setLoadMoreFailed(true);
        return;
      }
      setItems((current) => [...current, ...parsed.data.items]);
      setCursor(parsed.data.nextCursor);
    } catch {
      setLoadMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, scope]);

  const openCancel = useCallback((row: Row) => {
    setCancelError(null);
    setCancelRow(row);
  }, []);

  const closeCancel = useCallback(() => {
    if (cancelPending) return;
    setCancelRow(null);
    setCancelError(null);
  }, [cancelPending]);

  const confirmCancel = useCallback(
    async (scope: CancelScope) => {
      if (cancelRow === null) return;
      setCancelPending(true);
      setCancelError(null);
      const outcome = await requestCancelBooking(cancelRow.id, scope);
      setCancelPending(false);

      // Which loaded rows the server just deleted. A series cancellation takes this row and
      // the occurrences after it — the ones with a higher position in the same series —
      // and deliberately leaves the earlier ones, which are still the reader's to keep.
      const gone = (item: MyBookingSummaryWire): boolean =>
        item.id === cancelRow.id ||
        (scope === 'series' &&
          item.series !== null &&
          cancelRow.series !== null &&
          item.series.id === cancelRow.series.id &&
          item.series.position !== null &&
          cancelRow.series.position !== null &&
          item.series.position > cancelRow.series.position);

      // What the surviving earlier occurrences of the same series lose. Their own count of
      // what follows them was read when the page loaded, and every row this cancellation
      // takes came after them — a row still saying "and the 6 after it" would be offering
      // to cancel bookings that are already gone.
      const removed = scope === 'series' ? (cancelRow.series?.following ?? 0) + 1 : 1;
      const shorten = (item: MyBookingSummaryWire): MyBookingSummaryWire =>
        item.series === null || cancelRow.series === null || item.series.id !== cancelRow.series.id
          ? item
          : {
              ...item,
              series: { ...item.series, following: Math.max(0, item.series.following - removed) },
            };

      if (outcome.ok) {
        push(
          'success',
          scope === 'series'
            ? dict.booking.cancelledSeries(removed)
            : dict.booking.cancelled(cancelRow.title),
        );
        setItems((current) => current.filter((item) => !gone(item)).map(shorten));
        setCancelRow(null);
        return;
      }

      if (outcome.reason === 'unreachable') {
        setCancelError(dict.booking.unreachable);
        return;
      }

      setCancelError(dict.errors[outcome.code]);
      // Already gone, or no longer ours: either way this row no longer belongs in the list.
      if (outcome.code === 'BOOKING_NOT_FOUND' || outcome.code === 'FORBIDDEN') {
        setItems((current) => current.filter((item) => item.id !== cancelRow.id));
      }
    },
    [cancelRow, push, dict],
  );

  const loadMoreControl =
    cursor === null ? null : (
      <div className="my-bookings-load-more">
        <button
          className="ghost-button"
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
        >
          {loadingMore ? dict.myBookings.loadingMore : dict.myBookings.loadMore}
        </button>
        {loadMoreFailed ? (
          <p className="form-error" role="alert">
            {dict.myBookings.loadMoreFailed}
          </p>
        ) : null}
      </div>
    );

  return (
    <>
      {rows.length === 0 ? (
        <div className="my-bookings-message">
          <h2>{dict.myBookings.empty(scope)}</h2>
          <p>{dict.myBookings.emptyDetail(scope)}</p>
          {scope === 'upcoming' ? (
            <a className="empty-state-link" href="/dashboard">
              {dict.myBookings.goToSchedule}
            </a>
          ) : null}
        </div>
      ) : scope === 'upcoming' ? (
        <>
          <ul className="my-bookings-list">
            {rows.map((row) => (
              <li className="my-booking-row" key={row.id}>
                <a
                  className="my-booking-row__link"
                  href={`/rooms/${row.roomId}?week=${row.weekKey}`}
                  aria-label={dict.myBookings.rowLabel(
                    row.title,
                    row.roomName,
                    row.dayLabel,
                    row.userTime,
                  )}
                >
                  <span className="my-booking-row__title">{row.title}</span>
                  <span className="my-booking-row__meta tabular">
                    {row.roomName} · {row.dayLabel} · {row.userTime}
                  </span>
                </a>
                <SeriesTag series={row.series} showPosition locale={locale} />
                <button className="ghost-button" type="button" onClick={() => openCancel(row)}>
                  {dict.myBookings.cancel}
                </button>
              </li>
            ))}
          </ul>
          {loadMoreControl}
        </>
      ) : (
        <>
          {months.map((month) => (
            <section className="past-month" key={month.label}>
              <h2 className="past-month__label tabular">{month.label}</h2>
              <ul className="past-list">
                {month.rows.map((row) => (
                  <li className="past-line" key={row.id}>
                    <a
                      className="past-row"
                      href={`/rooms/${row.roomId}?week=${row.weekKey}`}
                      aria-label={dict.myBookings.rowLabel(
                        row.title,
                        row.roomName,
                        row.dayLabel,
                        row.userTime,
                      )}
                    >
                      <span className="past-row__title">{row.title}</span>
                      <span className="past-row__meta tabular">
                        {row.roomName} · {row.dayLabel} · {row.userTime}
                      </span>
                    </a>
                    <SeriesTag series={row.series} showPosition={false} locale={locale} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {loadMoreControl}
        </>
      )}

      {cancelRow === null ? null : (
        <CancelBookingDialog
          target={cancelRow.cancelTarget}
          pending={cancelPending}
          error={cancelError}
          locale={locale}
          onConfirm={(scope) => void confirmCancel(scope)}
          onClose={closeCancel}
        />
      )}
    </>
  );
}
