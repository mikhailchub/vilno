import type { MyBookingsScope } from '@/contracts/my-bookings';

export const myBookingsCopy = {
  eyebrow: 'Your bookings',
  title: 'My bookings',
  backToSchedule: 'Back to schedule',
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
  loadMore: 'Load more',
  loadingMore: 'Loading…',
  loadMoreFailed: 'Could not load more bookings. Please try again.',
  loadFailed: 'Your bookings could not be loaded',
  loadFailedDetail: 'The server did not answer. Your session is still active — nothing was lost.',
} as const;
