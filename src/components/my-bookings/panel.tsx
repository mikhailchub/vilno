'use client';

import { useCallback, useMemo, useState } from 'react';

import {
  CancelBookingDialog,
  requestCancelBooking,
  type CancelTarget,
} from '@/components/booking/cancel-booking';
import { bookingCopy } from '@/components/booking/copy';
import { ToastViewport, useToasts } from '@/components/ui/toast';
import { MY_BOOKINGS_PAGE_SIZE_DEFAULT } from '@/contracts/limits';
import {
  myBookingsPageSchema,
  type MyBookingsScope,
  type MyBookingSummaryWire,
} from '@/contracts/my-bookings';
import { formatInZone, isoWeekKey, officeDateOf, OFFICE_TZ, parseIsoInstant } from '@/domain/time';

import { myBookingsCopy } from './copy';

interface Row {
  readonly id: string;
  readonly roomId: string;
  readonly roomName: string;
  readonly title: string;
  readonly dayLabel: string;
  readonly weekKey: string;
  readonly userTime: string;
  readonly cancelTarget: CancelTarget;
}

/**
 * Parses the wire instants into the labels the row and its cancel dialog need. Runs on both
 * the initial page (handed down from the server) and every "load more" page fetched in the
 * browser, so it stays a pure function rather than something computed twice in two places.
 */
function toRow(item: MyBookingSummaryWire, userTimeZone: string): Row | null {
  const start = parseIsoInstant(item.startAt);
  const end = parseIsoInstant(item.endAt);
  if (start === null || end === null) return null;

  const dayLabel = `${formatInZone(start, OFFICE_TZ, 'en', 'weekday')} ${formatInZone(start, OFFICE_TZ, 'en', 'numericDate')}`;
  const userStart = formatInZone(start, userTimeZone, 'en', 'time');
  const userEnd = formatInZone(end, userTimeZone, 'en', 'time');

  return {
    id: item.id,
    roomId: item.roomId,
    roomName: item.roomName,
    title: item.title,
    dayLabel,
    weekKey: isoWeekKey(officeDateOf(start)),
    userTime: `${userStart}–${userEnd}`,
    cancelTarget: {
      id: item.id,
      title: item.title,
      roomName: item.roomName,
      dayLabel,
      userStart,
      userEnd,
      userTimeZone,
      officeStart: formatInZone(start, OFFICE_TZ, 'en', 'time'),
      officeEnd: formatInZone(end, OFFICE_TZ, 'en', 'time'),
    },
  };
}

export function MyBookingsPanel({
  scope,
  userTimeZone,
  initialItems,
  initialCursor,
}: {
  scope: MyBookingsScope;
  userTimeZone: string;
  initialItems: readonly MyBookingSummaryWire[];
  initialCursor: string | null;
}) {
  const { toasts, push, dismiss } = useToasts();
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null);
  const [cancelPending, setCancelPending] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const rows = useMemo(
    () => items.map((item) => toRow(item, userTimeZone)).filter((row): row is Row => row !== null),
    [items, userTimeZone],
  );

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
      push('success', bookingCopy.cancelled(cancelTarget.title));
      setItems((current) => current.filter((item) => item.id !== cancelTarget.id));
      setCancelTarget(null);
      return;
    }

    setCancelError(bookingCopy.errorFor(outcome.code));
    // Already gone, or no longer ours: either way this row no longer belongs in the list.
    if (outcome.code === 'BOOKING_NOT_FOUND' || outcome.code === 'FORBIDDEN') {
      setItems((current) => current.filter((item) => item.id !== cancelTarget.id));
    }
  }, [cancelTarget, push]);

  return (
    <>
      {rows.length === 0 ? (
        <div className="my-bookings-message">
          <h2>{myBookingsCopy.empty(scope)}</h2>
          <p>{myBookingsCopy.emptyDetail(scope)}</p>
          {scope === 'upcoming' ? (
            <a className="empty-state-link" href="/dashboard">
              {myBookingsCopy.goToSchedule}
            </a>
          ) : null}
        </div>
      ) : (
        <>
          <ul className="my-bookings-list">
            {rows.map((row) => (
              <li className="my-booking-row" key={row.id}>
                <a
                  className="my-booking-row__link"
                  href={`/rooms/${row.roomId}?week=${row.weekKey}`}
                  aria-label={myBookingsCopy.rowLabel(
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
                {scope === 'upcoming' ? (
                  <button
                    className="ghost-button"
                    type="button"
                    onClick={() => openCancel(row.cancelTarget)}
                  >
                    {myBookingsCopy.cancel}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>

          {cursor === null ? null : (
            <div className="my-bookings-load-more">
              <button
                className="ghost-button"
                type="button"
                onClick={() => void loadMore()}
                disabled={loadingMore}
              >
                {loadingMore ? myBookingsCopy.loadingMore : myBookingsCopy.loadMore}
              </button>
              {loadMoreFailed ? (
                <p className="form-error" role="alert">
                  {myBookingsCopy.loadMoreFailed}
                </p>
              ) : null}
            </div>
          )}
        </>
      )}

      {cancelTarget === null ? null : (
        <CancelBookingDialog
          target={cancelTarget}
          pending={cancelPending}
          error={cancelError}
          onConfirm={() => void confirmCancel()}
          onClose={closeCancel}
        />
      )}
      <ToastViewport toasts={toasts} onDismiss={dismiss} dismissLabel={bookingCopy.dismiss} />
    </>
  );
}
