// The one place in the project that constructs dates and does time-zone math (§6.5). The
// rest of the code imports from here; guard-time enforces the boundary.

export { OFFICE_TZ, SLOT_MIN, SLOTS_PER_DAY, WORK_END_MIN, WORK_START_MIN } from './constants';
export type {
  OfficeDate,
  OfficeLocal,
  OfficeLocalInput,
  WeekGrid,
  WeekGridCell,
  WeekGridColumn,
} from './types';
export {
  addMinutes,
  addOfficeDays,
  durationMinutes,
  durationSeconds,
  fromOfficeLocal,
  isAlignedToSlot,
  isFuture,
  isoWeekKey,
  isWithinWorkingHours,
  nowUtc,
  officeDateOf,
  officeMinuteOf,
  officeWeek,
  officeWorkingWindow,
  parseIsoInstant,
  parseIsoWeekKey,
  toOfficeLocal,
  weekRange,
} from './office';
export { buildWeekGrid, weekHasOffsetSplit } from './grid';
export type { Fmt, Locale } from './format';
export { formatInZone, formatWeekRange, isValidTimeZone, zoneOffsetLabel } from './format';
