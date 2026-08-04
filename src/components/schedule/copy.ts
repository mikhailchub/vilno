export const scheduleCopy = {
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
  loadingSchedule: 'Loading schedule',
  noBookings: 'No bookings this week',
  roomIsFree: (room: string) => `${room} is free from 09:00 to 19:00 every day.`,
  chooseSlot: 'Pick a slot to start.',
  viewAvailableSlots: 'View available slots',
  scheduleError: 'Schedule could not be loaded',
  scheduleErrorDetail:
    'The server did not answer. Your session is still active — nothing was lost.',
  tryAgain: 'Try again',
  bookingLabel: (title: string, author: string, start: string, end: string) =>
    `${title}, booked by ${author}, ${start} to ${end}`,
  shiftedDayLabel: (shift: -1 | 1) => (shift > 0 ? 'plus one day' : 'minus one day'),
} as const;
