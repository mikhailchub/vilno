'use client';

import { bookingCopy } from './copy';
import { useComposer } from './create-booking';

/**
 * The call to action of the empty week. It opens the same form as a cell click, on the
 * earliest cell that is still free, so an empty grid is never a dead end (§9.3).
 */
export function NewBookingButton({ className }: { className: string }) {
  const composer = useComposer();
  const disabled = composer === null || !composer.hasFreeSlot;

  return (
    <button
      className={className}
      type="button"
      onClick={() => composer?.openFirstFree()}
      disabled={disabled}
    >
      {disabled ? bookingCopy.weekFullyBooked : bookingCopy.newBooking}
    </button>
  );
}
