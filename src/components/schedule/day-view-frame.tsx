'use client';

import { useState, type ReactNode } from 'react';

import type { DayOption } from '@/components/booking/types';
import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';

type ViewMode = 'week' | 'day';

/**
 * Wraps the (server-rendered) grid with the ≤640px "day view" switch (§9.3): the week grid
 * always scrolls horizontally with a sticky time column, and this adds the option to instead
 * show one day at a time. The switch itself is decoration only — `data-view`/`data-active-day`
 * drive CSS that shows or hides already-rendered day columns, so no additional request or
 * server render is needed to change which day is visible.
 */
export function DayViewFrame({
  days,
  initialDayIndex,
  locale,
  children,
}: {
  days: readonly DayOption[];
  initialDayIndex: number;
  locale: Locale;
  children: ReactNode;
}) {
  const dict = getDictionary(locale).schedule;
  const [view, setView] = useState<ViewMode>('week');
  const [activeDay, setActiveDay] = useState(initialDayIndex);
  const activeLabel = days[activeDay]?.label ?? '';

  return (
    <div className="schedule-grid-shell" data-view={view} data-active-day={activeDay}>
      <div className="day-view-controls">
        <button
          type="button"
          className="text-button"
          onClick={() => setView((current) => (current === 'week' ? 'day' : 'week'))}
        >
          {view === 'week' ? dict.dayViewToggle : dict.weekViewToggle}
        </button>
        {view === 'day' ? (
          <div className="day-view-controls__nav" role="group" aria-label={dict.calendarNavigation}>
            <button
              type="button"
              className="icon-button"
              onClick={() => setActiveDay((day) => Math.max(0, day - 1))}
              disabled={activeDay === 0}
              aria-label={dict.previousDay}
            >
              ‹
            </button>
            <span className="day-view-controls__label tabular">{activeLabel}</span>
            <button
              type="button"
              className="icon-button"
              onClick={() => setActiveDay((day) => Math.min(days.length - 1, day + 1))}
              disabled={activeDay >= days.length - 1}
              aria-label={dict.nextDay}
            >
              ›
            </button>
          </div>
        ) : null}
      </div>
      {children}
    </div>
  );
}
