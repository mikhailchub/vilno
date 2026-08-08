import type { MyBookingsScope } from '@/contracts/my-bookings';
import type { ErrorCode } from '@/contracts/error-codes';

// A series refusal names how many dates it is about and which weekday they fall on, and a
// sentence does not open with a digit. The range is closed at MAX_SERIES_OCCURRENCES, so
// spelling the twelve out is a table rather than a rule.
const COUNT_WORDS = [
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
];

/** Indexed by ISO weekday, 1 = Monday, as everything else that names a day here. */
const WEEKDAY_PLURALS = [
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays',
  'Sundays',
];

// The single source of truth for the SHAPE of every dictionary (§9.1). Deliberately no
// `as const`: that would turn every value into a string literal type, and `uk` would then
// have to repeat these exact English sentences to typecheck. Left as inferred `string` (and
// as the inferred signature for every function value), a missing key, an extra key, or a
// wrong nesting in `uk` is a `typecheck` failure instead of a silent gap in the UI.
export const en = {
  errors: {
    VALIDATION_FAILED: 'Some fields need fixing.',
    TITLE_INVALID: 'A title of 1 to 100 characters is required.',
    NOT_ALIGNED: 'Bookings start and end on the half hour.',
    DURATION_INVALID: 'A booking lasts between 30 minutes and 4 hours.',
    OUTSIDE_WORKING_HOURS: 'A booking fits inside one office day, 09:00 to 19:00.',
    IN_THE_PAST: 'That slot has already started. Pick a later one.',
    SLOT_TAKEN: 'Someone booked this slot first. The grid now shows it as taken.',
    ROOM_NOT_FOUND: 'That room is no longer available.',
    BOOKING_NOT_FOUND: 'That booking is already gone.',
    NOTIFICATION_NOT_FOUND: 'That notification is already gone.',
    RANGE_TOO_LARGE: 'That date range is too large.',
    EMAIL_TAKEN: 'That email address is already registered.',
    INVALID_CREDENTIALS: 'That email or password is not right.',
    UNAUTHENTICATED: 'Your session has ended. Sign in again.',
    FORBIDDEN: 'That request was refused.',
    EMAIL_NOT_VERIFIED: 'Confirm your email address to continue.',
    VERIFICATION_INVALID: 'That verification link is no longer valid.',
    TOO_MANY_REQUESTS: 'Too many attempts. Please wait and try again.',
    INTERNAL_ERROR: 'Something went wrong on our side.',
  } satisfies Record<ErrorCode, string>,

  // Band one of the header, identical on every authenticated screen. The product has exactly
  // two destinations and they are tabs, so these labels carry the same weight as each other
  // and none of them may wrap: under 640px the second one shortens instead (§9.2).
  common: {
    language: 'Language',
    navigation: 'Destinations',
    schedule: 'Schedule',
    myBookings: 'My bookings',
    myBookingsShort: 'Bookings',
    signOut: 'Sign out',
    signingOut: 'Signing out…',
  },

  // An eyebrow is a label, not a sentence: uppercase type tracked at 0.12em stops being
  // readable after about three words, so every one of them stays inside 24 characters and
  // the wit lives in the 16px lede under the title instead (§9.2).
  home: {
    eyebrow: 'Vilno · rooms',
    tagline: 'Meeting rooms without the drama. Book a place for the conversation that needs one.',
    createAccount: 'Create account',
    signIn: 'Sign in',
  },

  notFound: {
    eyebrow: 'Vilno · 404',
    title: 'This page does not exist',
    detail: 'The address may be mistyped, or the room it named is no longer here.',
    back: 'Go to the schedule',
  },

  auth: {
    login: {
      eyebrow: 'Welcome back',
      title: 'Sign in to Vilno',
      submit: 'Sign in',
      pending: 'Signing in…',
    },
    register: {
      eyebrow: 'Space for good work',
      title: 'Create your account',
      submit: 'Create account',
      pending: 'Creating account…',
    },
    name: 'Name',
    email: 'Email',
    password: 'Password',
    genericError: 'Something went wrong. Please try again.',
    unreachable: 'Vilno could not be reached. Please try again.',
    newToVilno: 'New to Vilno?',
    createAccountLink: 'Create an account',
    alreadyHaveAccount: 'Already have an account?',
    signInLink: 'Sign in',
  },

  booking: {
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
    dismiss: 'Dismiss',
    created: (title: string, day: string, start: string, end: string) =>
      `Booked "${title}" on ${day}, ${start}–${end}`,
    unreachable: 'Vilno could not be reached. Please try again.',
    cancelDialogTitle: 'Cancel booking',
    yourTime: 'Your time',
    officeTime: 'Office time',
    cancelWarning: 'This cannot be undone.',
    // The safe action is a verb on its own; only the destructive one keeps its object, so
    // the two buttons differ in weight and neither wraps under the Ukrainian dictionary.
    keepBooking: 'Keep',
    cancelBooking: 'Cancel booking',
    cancelling: 'Cancelling…',
    cancelled: (title: string) => `Cancelled "${title}"`,

    // Weekly series (§14, no. 8). A button that creates eight rows says eight, and a
    // refusal says which dates rather than which rule.
    repeatWeekly: 'Repeat weekly',
    times: 'Times',
    seriesSummary: (weekday: string, first: string, last: string) =>
      `${weekday} · ${first} → ${last}`,
    submitSeries: (count: number) => `Book ${count} times`,
    createdSeries: (count: number) => `${count} bookings created.`,
    seriesTaken: (count: number, weekday: number) =>
      `${COUNT_WORDS[count - 1] ?? count} of those ${WEEKDAY_PLURALS[weekday - 1] ?? ''} ` +
      `${count === 1 ? 'is' : 'are'} taken. Nothing was booked.`,
    seriesRace: 'Somebody took one of those slots while you were deciding. Try again.',
    seriesOutsideHours: 'Some of those dates fall outside working hours.',
    // The blocking booking is named where there is one; a date refused on its own merits
    // has nothing to name and the line stops at the time.
    conflictLine: (date: string, time: string, title: string | null) =>
      title === null ? `${date} · ${time}` : `${date} · ${time} — ${title}`,
    cancelScope: 'What to cancel',
    cancelScopeOne: 'This one',
    cancelScopeSeries: (count: number) =>
      count === 1 ? 'This and the one after it' : `This and the ${count} after it`,
    cancelSeries: (count: number) => `Cancel ${count} bookings`,
    cancelledSeries: (count: number) => `${count} bookings cancelled.`,
  },

  // Email confirmation (§14, no. 6). The band's sentence names what is closed rather than
  // what is wrong: an unconfirmed reader keeps the whole schedule and loses one verb.
  verify: {
    band: {
      text: 'Confirm your email to make bookings.',
      open: 'Open the link',
      resend: 'Send again',
      cooldown: (seconds: number) => `Send again in ${seconds} s`,
      resent: 'A new link is in the band.',
      tooSoon: 'Wait a minute before asking again.',
      unreachable: 'Vilno could not be reached. Please try again.',
    },
    eyebrow: 'Vilno · account',
    // The address is mono, like every other machine-shaped value in the product, so the lede
    // is composed around it rather than handed over as one sentence.
    confirmTitle: 'Confirm your email',
    confirmLedeBefore: 'This confirms',
    confirmLedeAfter: 'and returns you to the schedule.',
    confirm: 'Confirm',
    confirming: 'Confirming…',
    expiredTitle: 'This link has expired',
    expiredLede: 'Links last an hour. Nothing was lost — ask for another.',
    sendNewLink: 'Send a new link',
    signIn: 'Sign in',
    confirmed: 'Email confirmed.',
    // Inside the create dialog, beside the primary it disables.
    blocked: 'Confirm your email first.',
    blockedAction: 'Send the link again',
  },

  // End-of-booking notifications (§14, no. 7). The sentence states the fact and stops: it
  // does not advise the reader to wrap up, and it does not apologise for the room.
  notifications: {
    label: 'Notifications',
    unreadLabel: (unread: number) => `Notifications, ${unread} unread`,
    title: 'Notifications',
    empty: 'No notifications.',
    endsNext: (title: string, time: string, room: string) =>
      `${title} ends at ${time} — ${room} is taken straight after.`,
    meta: (room: string, time: string, who: string) => `${room} · ${time} · ${who}`,
  },

  schedule: {
    // Short day names ship with the dictionary rather than coming out of the runtime's
    // calendar data: that keeps both grids in one typographic register — sentence case in
    // each language's own convention — instead of whatever case the installed CLDR happens
    // to carry for that locale. Indexed by ISO weekday, 1 = Monday.
    dayName: (weekday: number): string =>
      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][weekday - 1] ?? '',
    rooms: 'Rooms',
    availableRooms: 'Available rooms',
    seats: 'Seats',
    expandRooms: 'Expand rooms',
    collapseRooms: 'Collapse rooms',
    collapseBlocked: 'Clear the filter to collapse',
    allCapacities: 'Any capacity',
    clearFilter: 'Clear filter',
    filteredRooms: (visible: number, total: number, capacity: number) =>
      `${visible} of ${total} rooms seat ${capacity} or more`,
    noFilteredRooms: (capacity: number) => `No rooms seat ${capacity} or more`,
    roomsUnavailable: 'Rooms unavailable',
    noConfiguredRooms: 'No meeting rooms have been configured.',
    roomMeta: (floor: number, capacity: number) => `floor ${floor} · ${capacity} seats`,
    preparingSchedule: 'Preparing your local schedule',
    detectingTimeZone: 'Detecting your timezone…',
    timesIn: 'Times in',
    officeHours: 'office 09:00–19:00',
    offsetChanges: 'Offsets change during this week; each affected day is labelled.',
    previousWeek: 'Previous week',
    nextWeek: 'Next week',
    thisWeek: 'This week',
    calendarNavigation: 'Calendar week navigation',
    weekLabel: (week: string, range: string) => `${week} · ${range}`,
    noBookings: 'No bookings this week',
    roomIsFree: (room: string) => `${room} is free from 09:00 to 19:00 every day.`,
    chooseSlot: 'Pick a slot to start.',
    scheduleError: 'Schedule could not be loaded',
    scheduleErrorDetail:
      'The server did not answer. Your session is still active — nothing was lost.',
    tryAgain: 'Try again',
    // The repeat glyph is never the only carrier of "this happens every week": a 30-minute
    // chip has no room for it, and a screen reader is handed the word either way.
    bookingLabel: (title: string, author: string, start: string, end: string, weekly: boolean) =>
      `${title}, booked by ${author}, ${start} to ${end}${weekly ? ', weekly' : ''}`,
    cancelableBookingLabel: (title: string, start: string, end: string, weekly: boolean) =>
      `${title}, your booking, ${start} to ${end}${weekly ? ', weekly' : ''}. Press to cancel.`,
    shiftedDayLabel: (shift: -1 | 1): string => (shift > 0 ? 'plus one day' : 'minus one day'),
    // The segmented switch shows one word per segment; the longer form is what assistive
    // technology reads, since "Day" on its own says nothing about what it switches.
    viewSwitch: 'Grid view',
    viewWeek: 'Week',
    viewDay: 'Day',
    dayViewToggle: 'Day view',
    weekViewToggle: 'Week view',
    previousDay: 'Previous day',
    nextDay: 'Next day',
  },

  myBookings: {
    eyebrow: 'Your bookings',
    title: 'My bookings',
    tabsLabel: 'Booking sections',
    tabLabel: (scope: MyBookingsScope): string => (scope === 'upcoming' ? 'Upcoming' : 'Past'),
    loadingRows: 'Loading your bookings',
    empty: (scope: MyBookingsScope): string =>
      scope === 'upcoming' ? 'No upcoming bookings' : 'No past bookings',
    emptyDetail: (scope: MyBookingsScope): string =>
      scope === 'upcoming'
        ? 'Book a room and it will show up here.'
        : 'Bookings move here once they end.',
    goToSchedule: 'Go to schedule',
    rowLabel: (title: string, room: string, day: string, time: string): string =>
      `${title}, ${room}, ${day}, ${time}`,
    cancel: 'Cancel',
    // The tag beside an upcoming row says which of how many; a past row keeps the glyph and
    // drops the fraction, because the series it belonged to may no longer be whole.
    seriesPosition: (position: number, total: number) =>
      `Occurrence ${position} of ${total}, weekly`,
    seriesMember: 'Part of a weekly series',
    loadMore: 'Load more',
    loadingMore: 'Loading…',
    loadMoreFailed: 'Could not load more bookings. Please try again.',
    loadFailed: 'Your bookings could not be loaded',
    loadFailedDetail: 'The server did not answer. Your session is still active — nothing was lost.',
  },
};

export type Dictionary = typeof en;
