'use client';

import { useCallback, useMemo, useState } from 'react';

import {
  CancelBookingDialog,
  requestCancelBooking,
  type CancelTarget,
} from '@/components/booking/cancel-booking';
import { ToastViewport, useToasts } from '@/components/ui/toast';
import { MY_BOOKINGS_PAGE_SIZE_DEFAULT } from '@/contracts/limits';
import {
  myBookingsPageSchema,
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
    },
  };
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
  const { toasts, push, dismiss } = useToasts();
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null);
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

  const openCancel = useCallback((target: CancelTarget) => {
    setCancelError(null);
    setCancelTarget(target);
  }, []);

  const closeCancel = useCallback(() => {
    if (cancelPending) return;
    setCancelTarget(null);
    setCancelError(null);
  }, [cancelPending]);

  const confirmCancel = useCallback(async () => {
    if (cancelTarget === null) return;
    setCancelPending(true);
    setCancelError(null);
    const outcome = await requestCancelBooking(cancelTarget.id);
    setCancelPending(false);

    if (outcome.ok) {
      push('success', dict.booking.cancelled(cancelTarget.title));
      setItems((current) => current.filter((item) => item.id !== cancelTarget.id));
      setCancelTarget(null);
      return;
    }

    if (outcome.reason === 'unreachable') {
      setCancelError(dict.booking.unreachable);
      return;
    }

    setCancelError(dict.errors[outcome.code]);
    // Already gone, or no longer ours: either way this row no longer belongs in the list.
    if (outcome.code === 'BOOKING_NOT_FOUND' || outcome.code === 'FORBIDDEN') {
      setItems((current) => current.filter((item) => item.id !== cancelTarget.id));
    }
  }, [cancelTarget, push, dict]);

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
                <button
                  className="ghost-button"
                  type="button"
                  onClick={() => openCancel(row.cancelTarget)}
                >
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
                  <li key={row.id}>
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
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {loadMoreControl}
        </>
      )}

      {cancelTarget === null ? null : (
        <CancelBookingDialog
          target={cancelTarget}
          pending={cancelPending}
          error={cancelError}
          locale={locale}
          onConfirm={() => void confirmCancel()}
          onClose={closeCancel}
        />
      )}
      <ToastViewport toasts={toasts} onDismiss={dismiss} dismissLabel={dict.booking.dismiss} />
    </>
  );
}
