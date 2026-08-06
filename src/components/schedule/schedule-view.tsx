'use client';

import { useLayoutEffect, useState, type ReactNode } from 'react';

import { Icon } from '@/components/ui/icon';
import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';

const NARROW_VIEWPORT_QUERY = '(max-width: 640px)';

type ViewMode = 'week' | 'day';

/**
 * Band two — this room, this week, this view — together with the grid it governs (§9.2).
 * The title block and the week navigation arrive already rendered from the server; what
 * lives here is the one piece of state the two share, which of the seven columns the reader
 * is looking at.
 *
 * The switch itself is decoration only: `data-view` and `data-active-day` drive CSS that
 * shows or hides columns the server already rendered, so changing day costs no request and
 * no re-render of the grid.
 */
export function ScheduleView({
  dayLabels,
  initialDayIndex,
  locale,
  info,
  weekNavigation,
  children,
}: {
  dayLabels: readonly string[];
  initialDayIndex: number;
  locale: Locale;
  info: ReactNode;
  weekNavigation: ReactNode;
  children: ReactNode;
}) {
  const dict = getDictionary(locale).schedule;
  const [view, setView] = useState<ViewMode>('week');
  const [activeDay, setActiveDay] = useState(initialDayIndex);

  // Day is what a phone opens on and Week is what a desktop opens on (§9.3). The server
  // cannot know which it is rendering for, so the answer is settled here, before the first
  // paint after hydration, and settled again whenever the viewport crosses 640px: the choice
  // is not carried across that boundary in either direction. It is what keeps a one-column
  // grid off a desktop that has no switch to leave it with, and a reader who prefers Week on
  // a phone keeps it for as long as the viewport stays narrow.
  useLayoutEffect(() => {
    const narrow = window.matchMedia(NARROW_VIEWPORT_QUERY);
    const sync = () => setView(narrow.matches ? 'day' : 'week');
    sync();
    narrow.addEventListener('change', sync);
    return () => narrow.removeEventListener('change', sync);
  }, []);

  const segmentClass = (mode: ViewMode) =>
    `view-switch__option${mode === view ? ' view-switch__option--active' : ''}`;

  return (
    <>
      <header className="page-band">
        <div className="page-band__info">{info}</div>
        <div className="page-band__controls">
          <div className="view-switch" role="group" aria-label={dict.viewSwitch}>
            <button
              type="button"
              className={segmentClass('week')}
              onClick={() => setView('week')}
              aria-label={dict.weekViewToggle}
              aria-pressed={view === 'week'}
            >
              {dict.viewWeek}
            </button>
            <button
              type="button"
              className={segmentClass('day')}
              onClick={() => setView('day')}
              aria-label={dict.dayViewToggle}
              aria-pressed={view === 'day'}
            >
              {dict.viewDay}
            </button>
          </div>

          {view === 'day' ? (
            <div className="week-navigation" role="group" aria-label={dict.calendarNavigation}>
              <button
                type="button"
                className="week-navigation__step"
                onClick={() => setActiveDay((day) => Math.max(0, day - 1))}
                disabled={activeDay === 0}
                aria-label={dict.previousDay}
              >
                <Icon name="chevron-left" />
              </button>
              <span className="week-navigation__label tabular">{dayLabels[activeDay] ?? ''}</span>
              <button
                type="button"
                className="week-navigation__step"
                onClick={() => setActiveDay((day) => Math.min(dayLabels.length - 1, day + 1))}
                disabled={activeDay >= dayLabels.length - 1}
                aria-label={dict.nextDay}
              >
                <Icon name="chevron-right" />
              </button>
            </div>
          ) : (
            weekNavigation
          )}
        </div>
      </header>

      <div className="schedule-grid-shell" data-view={view} data-active-day={activeDay}>
        {children}
      </div>
    </>
  );
}
