import { DateTime } from 'luxon';

import { OFFICE_TZ, SLOT_MIN, SLOTS_PER_DAY, WORK_START_MIN } from './constants';
import { officeMinuteOf, officeWorkingWindow } from './office';
import type { OfficeDate, WeekGrid, WeekGridCell, WeekGridColumn } from './types';

function userDateShiftOf(officeDate: OfficeDate, start: Date, userTz: string): -1 | 0 | 1 {
  const userDate = DateTime.fromJSDate(start, { zone: userTz }).toISODate();
  if (userDate === null) {
    throw new RangeError(`not a time zone: "${userTz}"`);
  }
  // Both dates land in one zone solely to count calendar days between them.
  const shift = DateTime.fromISO(userDate, { zone: 'utc' }).diff(
    DateTime.fromISO(officeDate, { zone: 'utc' }),
    'days',
  ).days;
  if (shift !== -1 && shift !== 0 && shift !== 1) {
    throw new RangeError(`user date shift out of range: ${shift}`);
  }
  return shift;
}

/**
 * The week as the user sees it: office columns of SLOTS_PER_DAY half-hour cells, each cell a
 * UTC instant plus the day the user's own calendar puts it on. Rendering never recomputes
 * time — it only formats what the grid carries.
 */
export function buildWeekGrid(p: { days: readonly OfficeDate[]; userTz: string }): WeekGrid {
  const columns: WeekGridColumn[] = p.days.map((officeDate) => {
    const cells: WeekGridCell[] = Array.from({ length: SLOTS_PER_DAY }, (_, slotIndex) => {
      const startMinute = WORK_START_MIN + slotIndex * SLOT_MIN;
      const start = officeMinuteOf(officeDate, startMinute);
      return {
        officeDate,
        slotIndex,
        start,
        end: officeMinuteOf(officeDate, startMinute + SLOT_MIN),
        userDateShift: userDateShiftOf(officeDate, start, p.userTz),
      };
    });
    return { officeDate, cells };
  });
  return {
    days: [...p.days],
    userTz: p.userTz,
    columns,
    cells: columns.flatMap((column) => column.cells),
  };
}

// EU and US move their clocks on different dates, so for a couple of weeks a year the usual
// office↔user offset does not hold for the whole week. Probing each day's window at both
// ends also catches a user-zone switch that happens mid-window (a US 02:00 local jump falls
// inside the office window as seen from America).
export function weekHasOffsetSplit(days: readonly OfficeDate[], userTz: string): boolean {
  const deltas = days.flatMap((day) => {
    const window = officeWorkingWindow(day);
    return [window.start, window.end].map((instant) => {
      const user = DateTime.fromJSDate(instant, { zone: userTz });
      if (!user.isValid) {
        throw new RangeError(`not a time zone: "${userTz}"`);
      }
      return user.offset - DateTime.fromJSDate(instant, { zone: OFFICE_TZ }).offset;
    });
  });
  return new Set(deltas).size > 1;
}
