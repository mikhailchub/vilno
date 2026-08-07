import { IANAZone } from 'luxon';

const DEFAULT_OFFICE_TZ = 'Europe/Kyiv';

// Domain code imports nothing from src/server/**, so the office zone is read straight from
// the environment: on the server it is startup-validated config, in the client bundle it is
// absent and the default applies. An invalid value falls back silently rather than throws —
// server/env.ts has already refused to boot in that case.
function readOfficeTz(): string {
  const value = process.env.OFFICE_TZ;
  return value !== undefined && IANAZone.isValidZone(value) ? value : DEFAULT_OFFICE_TZ;
}

export const OFFICE_TZ: string = readOfficeTz();

/** Office working window, in wall-clock minutes after office midnight. */
export const WORK_START_MIN = 540; // 09:00
export const WORK_END_MIN = 1140; // 19:00
export const SLOT_MIN = 30;

// DST in the office zone shifts at 03:00 local, outside the 09:00–19:00 window, so an office
// day never gains or loses a slot: the working window is always exactly 20 rows (§6.3).
export const SLOTS_PER_DAY = (WORK_END_MIN - WORK_START_MIN) / SLOT_MIN;

// What the grid draws, which is wider than what may be booked (D25). The working window has
// no hours around it to be an edge against, and for a reader in Los Angeles a grid that is
// only the window is night from top to bottom with no daylight anywhere in view to place it.
// These two move the rendering alone: invariant 4 keeps reading WORK_START_MIN / WORK_END_MIN,
// and both boundaries are inside 07:00–21:00, so every bookable half hour is still drawn.
export const GRID_START_MIN = 420; // 07:00
export const GRID_END_MIN = 1260; // 21:00

/** Rows one office column draws — 28, of which SLOTS_PER_DAY are bookable. */
export const GRID_ROWS_PER_DAY = (GRID_END_MIN - GRID_START_MIN) / SLOT_MIN;
