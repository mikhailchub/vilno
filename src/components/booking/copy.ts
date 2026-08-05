import type { ErrorCode } from '@/contracts/error-codes';

// English strings for the creation flow, in one place so the typed dictionaries of M8 have
// a single file to absorb. Error text is keyed by contract code, never by the server's
// message: the API sends `message` for curl and logs, and the interface owns what a person
// reads (§8).
const ERRORS: Partial<Record<ErrorCode, string>> = {
  TITLE_INVALID: 'A title of 1 to 100 characters is required.',
  NOT_ALIGNED: 'Bookings start and end on the half hour.',
  DURATION_INVALID: 'A booking lasts between 30 minutes and 4 hours.',
  OUTSIDE_WORKING_HOURS: 'A booking fits inside one office day, 09:00 to 19:00.',
  IN_THE_PAST: 'That slot has already started. Pick a later one.',
  SLOT_TAKEN: 'Someone booked this slot first. The grid now shows it as taken.',
  ROOM_NOT_FOUND: 'That room is no longer available.',
  BOOKING_NOT_FOUND: 'That booking is already gone.',
  VALIDATION_FAILED: 'Some fields need fixing.',
  UNAUTHENTICATED: 'Your session has ended. Sign in again to book.',
  FORBIDDEN: 'That request was refused.',
  INTERNAL_ERROR: 'Something went wrong on our side.',
};

export const bookingCopy = {
  newBooking: 'New booking',
  bookSlot: (day: string, start: string, end: string) => `Book ${day}, ${start}–${end}`,
  weekFullyBooked: 'This week is fully booked',
  dialogTitle: 'New booking',
  room: 'Room',
  day: 'Day',
  from: 'From',
  to: 'To',
  dayFull: (label: string) => `${label} — no free slot`,
  title: 'Title',
  titlePlaceholder: 'What is this meeting about?',
  submit: 'Create booking',
  submitting: 'Creating…',
  cancel: 'Cancel',
  close: 'Close',
  dismiss: 'Dismiss',
  created: (title: string, day: string, start: string, end: string) =>
    `Booked "${title}" on ${day}, ${start}–${end}`,
  unreachable: 'Vilno could not be reached. Please try again.',
  errorFor: (code: ErrorCode): string => ERRORS[code] ?? 'The booking was refused.',
  cancelDialogTitle: 'Cancel booking',
  yourTime: 'Your time',
  officeTime: 'Office time',
  cancelWarning: 'This cannot be undone.',
  keepBooking: 'Keep booking',
  cancelBooking: 'Cancel booking',
  cancelling: 'Cancelling…',
  cancelled: (title: string) => `Cancelled "${title}"`,
} as const;
