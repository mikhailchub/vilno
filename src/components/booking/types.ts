// What the creation form needs to know about the week, resolved on the server. The client
// never recomputes an instant: it picks one of these and posts it back, exactly as the grid
// renders times it was handed rather than deriving them (§6.1).

/** One half-hour cell of one office day. */
export interface SlotOption {
  /** ISO instant of the cell start, the value posted as `startAt`. */
  readonly startAt: string;
  /** ISO instant of the cell end, the value posted as `endAt` when the booking stops here. */
  readonly endAt: string;
  /** Both ends formatted in the reader's own zone, matching the grid axis. */
  readonly startLabel: string;
  readonly endLabel: string;
  /** No booking covers this cell. */
  readonly free: boolean;
  /** The cell starts after the server clock, so invariant 6 lets it be booked. */
  readonly future: boolean;
}

/** One office column of the visible week. */
export interface DayOption {
  readonly officeDate: string;
  /** Weekday and date as the column header shows them, in office time. */
  readonly label: string;
  readonly slots: readonly SlotOption[];
}
