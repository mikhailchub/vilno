'use client';

import { useEffect, useState } from 'react';

import {
  GRID_ROWS_PER_DAY,
  nowUtc,
  officeDateOf,
  officeGridWindow,
  type OfficeDate,
} from '@/domain/time';

const TICK_MS = 60_000;

/**
 * Renders inside the "today" column only. The first client render must draw nothing — the
 * server has no clock reading of its own to agree on, so a value computed here on first paint
 * would race the one computed at request time and reintroduce the hydration mismatch this grid
 * already carries an open issue for. `now` starts `null` and is only set inside an effect,
 * which runs after hydration has already committed, so the extra element never appears in a
 * diff against server markup — only in one ordinary client-side re-render right after.
 */
export function NowLine({ officeDate }: { officeDate: OfficeDate }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(nowUtc());
    const id = window.setInterval(() => setNow(nowUtc()), TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  if (now === null || officeDateOf(now) !== officeDate) return null;

  // The band the grid draws, not the working window: since D25 the column starts at 07:00,
  // so a reader arriving at 08:15 sees the line above the first bookable hour instead of
  // seeing nothing at all.
  const { start, end } = officeGridWindow(officeDate);
  if (now.getTime() < start.getTime() || now.getTime() >= end.getTime()) return null;

  const fraction = (now.getTime() - start.getTime()) / (end.getTime() - start.getTime());

  return (
    <div
      className="now-line"
      style={{ top: `calc(${fraction} * ${GRID_ROWS_PER_DAY} * var(--slot-h))` }}
      aria-hidden="true"
    />
  );
}
