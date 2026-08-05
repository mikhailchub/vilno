import { ScheduleRetry } from '@/components/schedule/schedule-retry';
import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';

const SKELETON_ROWS = Array.from({ length: 5 }, (_, index) => index);

export function RowsSkeleton({ locale }: { locale: Locale }) {
  return (
    <ul
      className="my-bookings-list my-bookings-list--skeleton"
      role="status"
      aria-label={getDictionary(locale).myBookings.loadingRows}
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
export function MyBookingsErrorState({ locale }: { locale: Locale }) {
  const dict = getDictionary(locale);
  return (
    <div className="my-bookings-message my-bookings-message--error" role="alert">
      <h2>{dict.myBookings.loadFailed}</h2>
      <p>{dict.myBookings.loadFailedDetail}</p>
      <ScheduleRetry label={dict.schedule.tryAgain} />
    </div>
  );
}
