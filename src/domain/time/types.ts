/** Calendar date in the office time zone, always 'YYYY-MM-DD'. */
export type OfficeDate = string;

/** An instant broken into office-local wall-clock components. */
export interface OfficeLocal {
  readonly y: number;
  readonly m: number; // 1..12
  readonly d: number; // 1..31
  readonly hour: number;
  readonly minute: number;
  readonly weekday: number; // ISO: 1 = Monday .. 7 = Sunday
}

/** Wall time to pin onto the office calendar; the weekday is derived, never supplied. */
export type OfficeLocalInput = Omit<OfficeLocal, 'weekday'>;

export interface WeekGridCell {
  readonly officeDate: OfficeDate;
  readonly slotIndex: number; // 0..27 within the column
  readonly start: Date; // UTC instant of the slot start
  readonly end: Date;
  /** User-local calendar date of the slot start, relative to the office date, in days. */
  readonly userDateShift: -1 | 0 | 1;
  /** Inside the office working window, so invariant 4 would let a booking cover it (D25). */
  readonly bookable: boolean;
}

export interface WeekGridColumn {
  readonly officeDate: OfficeDate;
  readonly cells: readonly WeekGridCell[]; // exactly GRID_ROWS_PER_DAY
}

export interface WeekGrid {
  readonly days: readonly OfficeDate[];
  readonly userTz: string;
  readonly columns: readonly WeekGridColumn[]; // one per day
  /** The columns flattened in day order; 7 × 28 = 196 cells for a full week. */
  readonly cells: readonly WeekGridCell[];
}
