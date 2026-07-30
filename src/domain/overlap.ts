export interface Interval {
  readonly start: Date;
  readonly end: Date;
}

// Half-open intervals [start, end): a booking that ends exactly when another starts is not
// a conflict, so both comparisons are strict.
export const overlaps = (a: Interval, b: Interval): boolean => a.start < b.end && b.start < a.end;
