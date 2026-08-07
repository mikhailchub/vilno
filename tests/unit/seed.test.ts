import { describe, expect, it } from 'vitest';

import { officeWeek, toOfficeLocal } from '@/domain/time';

import { demoBookings, type DemoBooking } from '../../scripts/seed';

import { pick } from './time/helpers';

// Monday 2026-08-03 through Sunday 2026-08-09, each at 11:00 Kyiv (UTC+3) so the instant sits
// inside an office working day on the five weekdays and inside nothing on the other two.
const AUGUST_2026 = [3, 4, 5, 6, 7, 8, 9].map((day) => new Date(Date.UTC(2026, 7, day, 8, 0)));

const ONE_SLOT_TITLES = [
  'Morning assembly on Scheria',
  'Midday island stand-up',
  'Evening fleet sync',
];

function oneSlotBookings(now: Date): DemoBooking[] {
  return demoBookings(now).bookings.filter((booking) => ONE_SLOT_TITLES.includes(booking.title));
}

describe('the one-slot demo bookings', () => {
  // The set used to be pushed only when the seed ran on a weekday, which left the current week
  // three rows short and the compact-card assertion in the end-to-end suite with nothing to
  // find — red every Saturday and Sunday, in CI as much as on a laptop.
  it.each(AUGUST_2026)('are all present when the seed runs at %s', (now) => {
    expect(oneSlotBookings(now).map((booking) => booking.title)).toEqual(ONE_SLOT_TITLES);
  });

  it.each(AUGUST_2026)('land on a weekday of the current office week at %s', (now) => {
    const week = officeWeek(now);
    const weekdays = week.slice(0, 5);

    for (const booking of oneSlotBookings(now)) {
      expect(weekdays, booking.title).toContain(booking.date);
    }
  });

  it.each(AUGUST_2026)('stay half an hour long at %s', (now) => {
    for (const booking of oneSlotBookings(now)) {
      expect(booking.endMinute - booking.startMinute, booking.title).toBe(30);
    }
  });

  it('uses today while the office week is running, and the last weekday once it is over', () => {
    const dateOfFirst = (dayIndex: number): string | undefined =>
      oneSlotBookings(pick(AUGUST_2026, dayIndex))[0]?.date;

    expect(dateOfFirst(0)).toBe('2026-08-03');
    expect(dateOfFirst(4)).toBe('2026-08-07');
    // Both weekend days fall back to the same Friday, so the column a reader lands on is
    // populated on Saturday and still populated on Sunday.
    expect(dateOfFirst(5)).toBe('2026-08-07');
    expect(dateOfFirst(6)).toBe('2026-08-07');
  });

  it('never overlaps a booking the rest of the seed writes', () => {
    for (const now of AUGUST_2026) {
      const { bookings } = demoBookings(now);
      const label = `weekday ${toOfficeLocal(now).weekday}`;

      // The same half-open rule the product runs on, applied before the transaction opens:
      // the exclusion constraint would refuse an overlapping pair at insert time and take the
      // whole seed down with it, so a fallback that lands on an occupied slot has to be
      // impossible by construction rather than caught in production.
      for (const [index, booking] of bookings.entries()) {
        for (const other of bookings.slice(index + 1)) {
          if (other.roomSlug !== booking.roomSlug || other.date !== booking.date) continue;
          const collides =
            booking.startMinute < other.endMinute && other.startMinute < booking.endMinute;
          expect(collides, `${label}: ${booking.title} vs ${other.title}`).toBe(false);
        }
      }
    }
  });
});
