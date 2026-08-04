import {
  DURATION_MAX_MINUTES,
  DURATION_MIN_MINUTES,
  TITLE_MAX_LENGTH,
  TITLE_MIN_LENGTH,
} from '@/contracts/limits';

import {
  durationMinutes,
  isAlignedToSlot,
  isFuture,
  isWithinWorkingHours,
  SLOT_MIN,
  toOfficeLocal,
  WORK_END_MIN,
  WORK_START_MIN,
} from './time';

// The pure half of §5: invariants 1–6, which need nothing but the candidate itself and the
// office calendar. The three that need the database — the room exists, the slot is free, the
// actor is who they say — live in the service, because only it can ask.
//
// Every code here is its own entry in the §8 contract, so a rejected form can say which
// rule it broke instead of a generic "invalid". The field travels with the code: the form
// puts the message under the input the user has to change.

export type BookingRuleCode =
  | 'TITLE_INVALID'
  | 'NOT_ALIGNED'
  | 'DURATION_INVALID'
  | 'OUTSIDE_WORKING_HOURS'
  | 'IN_THE_PAST';

export type BookingRuleField = 'title' | 'startAt' | 'endAt';

export interface BookingRuleError {
  readonly code: BookingRuleCode;
  readonly field: BookingRuleField;
}

export interface BookingCandidate {
  readonly title: string;
  readonly startAt: Date;
  readonly endAt: Date;
}

/**
 * Which end of the interval left the working window. A start before 09:00 — or so late that
 * no half-hour fits before 19:00 — is the user's start problem; anything else that fails
 * isWithinWorkingHours (a long booking, or one crossing office midnight) is the end's.
 */
function outsideWorkingHoursField(startAt: Date): BookingRuleField {
  const start = toOfficeLocal(startAt);
  const startMinute = start.hour * 60 + start.minute;
  return startMinute < WORK_START_MIN || startMinute > WORK_END_MIN - SLOT_MIN
    ? 'startAt'
    : 'endAt';
}

/**
 * Every pure invariant a candidate breaks, in the order of §5. The caller answers with the
 * first — one message under one input beats five at once — but the whole list stays
 * available, and building it costs nothing.
 */
export function checkBookingRules(candidate: BookingCandidate): BookingRuleError[] {
  const { title, startAt, endAt } = candidate;
  const errors: BookingRuleError[] = [];

  const titleLength = title.trim().length;
  if (titleLength < TITLE_MIN_LENGTH || titleLength > TITLE_MAX_LENGTH) {
    errors.push({ code: 'TITLE_INVALID', field: 'title' });
  }

  if (!isAlignedToSlot(startAt)) {
    errors.push({ code: 'NOT_ALIGNED', field: 'startAt' });
  } else if (!isAlignedToSlot(endAt)) {
    errors.push({ code: 'NOT_ALIGNED', field: 'endAt' });
  }

  // A reversed or empty interval lands here as well: its duration is zero or negative, and
  // so below the minimum. There is no separate code for it, and none is needed.
  const minutes = durationMinutes(startAt, endAt);
  if (minutes < DURATION_MIN_MINUTES || minutes > DURATION_MAX_MINUTES) {
    errors.push({ code: 'DURATION_INVALID', field: 'endAt' });
  }

  // Invariants 4 and 5 are one question: both ends inside 09:00–19:00 of the same office
  // day. Crossing office midnight fails it by construction, so it needs no separate check.
  if (!isWithinWorkingHours(startAt, endAt)) {
    errors.push({ code: 'OUTSIDE_WORKING_HOURS', field: outsideWorkingHoursField(startAt) });
  }

  // Last, so a past slot with an empty title still reports the title first: that is the
  // mistake the user can fix without changing what they meant to book.
  if (!isFuture(startAt)) {
    errors.push({ code: 'IN_THE_PAST', field: 'startAt' });
  }

  return errors;
}
