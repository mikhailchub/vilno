'use client';

import { bookingCopy } from './copy';
import { useComposer } from './create-booking';

/**
 * The call to action of the empty week. It opens the same form as a cell click, on the
 * earliest cell that is still free, so an empty grid is never a dead end (§9.3).
 *
 * What it renders comes from the prop, never from the context. During server rendering the
 * context is not always in place by the time this button is rendered, so deriving the label
 * or the disabled state from it produced HTML the client then disagreed with — an
 * intermittent hydration mismatch on exactly this screen. The context is used for the click
 * alone, which no markup depends on.
 */
export function NewBookingButton({
  className,
  hasFreeSlot,
}: {
  className: string;
  hasFreeSlot: boolean;
}) {
  const composer = useComposer();

  return (
    <button
      className={className}
      type="button"
      onClick={() => composer?.openFirstFree()}
      disabled={!hasFreeSlot}
    >
      {hasFreeSlot ? bookingCopy.newBooking : bookingCopy.weekFullyBooked}
    </button>
  );
}
