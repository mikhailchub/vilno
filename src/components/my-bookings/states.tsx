import { ScheduleRetry } from '@/components/schedule/schedule-retry';

import { myBookingsCopy } from './copy';

const SKELETON_ROWS = Array.from({ length: 5 }, (_, index) => index);

export function RowsSkeleton() {
  return (
    <ul
      className="my-bookings-list my-bookings-list--skeleton"
      role="status"
      aria-label={myBookingsCopy.loadingRows}
      aria-busy="true"
    >
      {SKELETON_ROWS.map((row) => (
        <li className="my-booking-row my-booking-row--skeleton" key={row}>
          <span />
          <span />
        </li>
      ))}
    </ul>
  );
}

// Reuses ScheduleRetry rather than a second copy of the same router.refresh() button: the
// action is identical, and the label it renders ("Try again") is not schedule-specific.
export function MyBookingsErrorState() {
  return (
    <div className="my-bookings-message my-bookings-message--error" role="alert">
      <h2>{myBookingsCopy.loadFailed}</h2>
      <p>{myBookingsCopy.loadFailedDetail}</p>
      <ScheduleRetry />
    </div>
  );
}
