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
  /** The cell is inside the office working window, so invariant 4 allows it (D25). */
  readonly bookable: boolean;
}

/** One office column of the visible week. */
export interface DayOption {
  readonly officeDate: string;
  /** Weekday and date as the column header shows them, in office time. */
  readonly label: string;
  readonly slots: readonly SlotOption[];
}

/**
 * The one definition of "this cell can be booked", shared by the grid, which turns such a
 * cell into a button, and by the dialog, which offers it in a select. Three separate
 * questions with one answer: keeping them together is what stops the two from disagreeing
 * about which cells a reader may point at.
 */
export function slotIsOpen(slot: SlotOption | undefined): slot is SlotOption {
  return slot !== undefined && slot.bookable && slot.free && slot.future;
}
