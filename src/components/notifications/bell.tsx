'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';

import { Icon } from '@/components/ui/icon';
import { useToasts } from '@/components/ui/toast';
import type {
  NotificationPanelState,
  NotificationPayload,
  NotificationRow,
} from '@/contracts/notifications';
import {
  formatInZone,
  isoWeekKey,
  officeDateOf,
  parseIsoInstant,
  type Locale,
} from '@/domain/time';
import { getDictionary, localizedRoomName } from '@/i18n';

import { requestNotificationPoll, requestNotificationRead } from './request';

/** §14, no. 7: every 25 seconds, and only while the tab is in front of somebody. */
const POLL_INTERVAL_MS = 25_000;

/** Above nine the exact number stops being information; that it is a lot still is. */
const BADGE_MAX = 9;

interface NotificationLines {
  /** The sentence, line one. */
  readonly sentence: string;
  /** Room, time and who takes it next, line two. */
  readonly meta: string;
  /** That room, that week — where activating the row goes. */
  readonly href: string;
}

/**
 * Turns a stored payload into the two lines a row and a toast both show. One function, so
 * the toast a poll raises and the row the panel draws for the same notification cannot end
 * up saying different things.
 *
 * Times are formatted here rather than stored formatted: the payload keeps the instant, and
 * the reader's zone and language decide the rest, exactly as everywhere else (§6.1).
 */
function linesOf(
  payload: NotificationPayload,
  userTimeZone: string,
  locale: Locale,
): NotificationLines | null {
  const endAt = parseIsoInstant(payload.endAt);
  if (endAt === null) return null;

  const dict = getDictionary(locale).notifications;
  const room = localizedRoomName(
    { nameEn: payload.roomNameEn, nameUk: payload.roomNameUk },
    locale,
  );
  const time = formatInZone(endAt, userTimeZone, locale, 'time');

  return {
    sentence: dict.endsNext(payload.title, time, room),
    meta: dict.meta(room, time, payload.nextAuthorName),
    href: `/rooms/${payload.roomId}?week=${isoWeekKey(officeDateOf(endAt))}`,
  };
}

/**
 * The bell in band one, its panel, and the polling behind both (§14, no. 7).
 *
 * The list and the count arrive as props from the Server Component, which read them straight
 * from the service; this component never fetches an initial state. All it adds is the poll,
 * and the poll's only visible effect is a toast per newly created notification followed by a
 * `router.refresh()` — so the panel and the count are still drawn from the server, once,
 * rather than patched here from a second copy of the state.
 */
export function NotificationBell({
  state,
  userTimeZone,
  locale,
}: {
  state: NotificationPanelState;
  userTimeZone: string;
  locale: Locale;
}) {
  const dict = getDictionary(locale).notifications;
  const router = useRouter();
  const { push } = useToasts();
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const bellRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // The poll is scheduled once and lives as long as the header does, so what it needs from
  // the render — the zone, the language, the queue — is read through a ref rather than
  // captured: a new toast tone or a locale switch must not restart the 25-second cycle.
  const announce = useRef<(payload: NotificationPayload) => void>(() => undefined);
  announce.current = (payload) => {
    const lines = linesOf(payload, userTimeZone, locale);
    if (lines !== null) push('notice', lines.sentence, lines.meta);
  };

  useEffect(() => {
    let timer: number | undefined;
    let running = false;

    const poll = async (): Promise<void> => {
      // One request in flight at a time: a slow answer must not let the next tick start a
      // second poll, which would race the first for the same INSERT.
      if (running) return;
      running = true;
      try {
        const result = await requestNotificationPoll();
        // Only `newItems` becomes a toast — never the unread list. Anything else would
        // re-announce the same notification every 25 seconds (§8).
        if (result === null || result.newItems.length === 0) return;
        for (const item of result.newItems) announce.current(item.payload);
        startTransition(() => router.refresh());
      } finally {
        running = false;
      }
    };

    const stop = (): void => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
    };

    const start = (): void => {
      stop();
      timer = window.setInterval(() => void poll(), POLL_INTERVAL_MS);
    };

    // Polling writes rows. A tab nobody is looking at must not be manufacturing
    // notifications for a reader who is not there, so hidden means stopped — not throttled.
    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'visible') {
        void poll();
        start();
      } else {
        stop();
      }
    };

    onVisibilityChange();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [router]);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) bellRef.current?.focus();
  }, []);

  // A popover, not a dialog: nothing is trapped and nothing behind it is inert. Escape and a
  // click outside are all it owes the reader, and Escape puts the focus back on the bell.
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close(true);
    };
    const onPointerDown = (event: MouseEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (panelRef.current?.contains(target) === true) return;
      if (bellRef.current?.contains(target) === true) return;
      close(false);
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [close, open]);

  // Read first, then navigate: the destination is server-rendered and reads the same rows
  // this call is updating, so starting the navigation alongside the request would race it
  // and draw the panel exactly as it was. The request never rejects — failure here is silent
  // by contract — so the wait is one round trip and not a place to get stuck.
  const openRow = async (row: NotificationRow, href: string): Promise<void> => {
    await requestNotificationRead(row.id);
    setOpen(false);
    router.push(href);
  };

  const unread = state.unreadCount;

  return (
    <div className="notifications">
      <button
        className={`icon-button notifications__bell${unread > 0 || open ? ' notifications__bell--live' : ''}`}
        type="button"
        // The count is in the name, which is why the badge itself is hidden: a reader who
        // cannot see the badge still hears how many there are.
        aria-label={unread > 0 ? dict.unreadLabel(unread) : dict.label}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        ref={bellRef}
      >
        <Icon name="bell" />
        {unread > 0 ? (
          <span className="notifications__badge tabular" aria-hidden="true">
            {unread > BADGE_MAX ? `${BADGE_MAX}+` : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="notifications__panel" ref={panelRef}>
          <p className="notifications__title">{dict.title}</p>
          {state.rows.length === 0 ? (
            <p className="notifications__empty">{dict.empty}</p>
          ) : (
            <ul className="notifications__list">
              {state.rows.map((row) => {
                const lines = linesOf(row.payload, userTimeZone, locale);
                if (lines === null) return null;
                return (
                  <li key={row.id}>
                    {/* One control, one destination: reading it and opening the week it is
                        about are the same action, because a reader who has read it is
                        already on their way there. */}
                    <button
                      className={`notification-row${row.read ? '' : ' notification-row--unread'}`}
                      type="button"
                      onClick={() => void openRow(row, lines.href)}
                    >
                      <span className="notification-row__dot" aria-hidden="true" />
                      <span className="notification-row__body">
                        <span className="notification-row__sentence">{lines.sentence}</span>
                        <span className="notification-row__meta tabular">{lines.meta}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
