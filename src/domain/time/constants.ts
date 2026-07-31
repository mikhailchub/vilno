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
// day never gains or loses a slot: the grid is always exactly 20 rows (§6.3 of the plan).
export const SLOTS_PER_DAY = (WORK_END_MIN - WORK_START_MIN) / SLOT_MIN;
