import type { Room } from '@/contracts/rooms';
import type { ScheduleBooking } from '@/contracts/schedule';
import {
  buildWeekGrid,
  durationMinutes,
  formatInZone,
  nowUtc,
  officeDateOf,
  OFFICE_TZ,
  SLOT_MIN,
  type OfficeDate,
  type WeekGridColumn,
} from '@/domain/time';

import { scheduleCopy } from './copy';
import { ScheduleRetry } from './schedule-retry';

type WeekGridProps = {
  room: Room;
  days: readonly OfficeDate[];
  userTimeZone: string;
  bookings: readonly ScheduleBooking[];
};

type GridSkeletonProps = {
  label?: string;
};

const SKELETON_DAYS = Array.from({ length: 7 }, (_, index) => index);
const SKELETON_SLOTS = Array.from({ length: 20 }, (_, index) => index);
const SKELETON_HOURS = Array.from({ length: 10 }, (_, index) => index);

function bookingPlacement(booking: ScheduleBooking, column: WeekGridColumn) {
  const slot = column.cells.findIndex((cell) => cell.start.getTime() === booking.startAt.getTime());
  if (slot < 0) return null;
  const span = Math.max(1, Math.round(durationMinutes(booking.startAt, booking.endAt) / SLOT_MIN));
  return { slot, span };
}

function BookingCard({
  booking,
  slot,
  span,
  userTimeZone,
}: {
  booking: ScheduleBooking;
  slot: number;
  span: number;
  userTimeZone: string;
}) {
  const start = formatInZone(booking.startAt, userTimeZone, 'en', 'time');
  const end = formatInZone(booking.endAt, userTimeZone, 'en', 'time');
  const label = scheduleCopy.bookingLabel(booking.title, booking.authorName, start, end);

  return (
    <article
      className={`booking-card booking-card--span-${Math.min(span, 3)}`}
      style={{ gridRow: `${slot + 1} / span ${span}` }}
      aria-label={label}
      title={label}
    >
      <strong>{booking.title}</strong>
      {span >= 2 ? (
        <span className="booking-card__meta tabular">
          {booking.authorName} · {start}–{end}
        </span>
      ) : null}
    </article>
  );
}

function DayColumn({
  column,
  bookings,
  userTimeZone,
  weekend,
  today,
}: {
  column: WeekGridColumn;
  bookings: readonly ScheduleBooking[];
  userTimeZone: string;
  weekend: boolean;
  today: boolean;
}) {
  return (
    <div
      className={`schedule-day${weekend ? ' schedule-day--weekend' : ''}${today ? ' schedule-day--today' : ''}${column.cells[0]?.userDateShift !== 0 ? ' schedule-day--shifted' : ''}`}
    >
      {column.cells.map((cell) => (
        <div className="schedule-slot" style={{ gridRow: cell.slotIndex + 1 }} key={cell.slotIndex}>
          {cell.userDateShift === 0 ? null : (
            <span
              className="date-shift"
              aria-label={scheduleCopy.shiftedDayLabel(cell.userDateShift)}
            >
              {cell.userDateShift > 0 ? '+1' : '−1'}
            </span>
          )}
        </div>
      ))}
      {bookings.map((booking) => {
        const placement = bookingPlacement(booking, column);
        return placement === null ? null : (
          <BookingCard
            booking={booking}
            slot={placement.slot}
            span={placement.span}
            userTimeZone={userTimeZone}
            key={booking.id}
          />
        );
      })}
    </div>
  );
}

export function GridSkeleton({ label = scheduleCopy.preparingSchedule }: GridSkeletonProps) {
  return (
    <div
      className="schedule-grid schedule-grid--skeleton"
      role="status"
      aria-label={label}
      aria-busy="true"
    >
      <div className="schedule-grid__header">
        <div className="time-head" />
        {SKELETON_DAYS.map((day) => (
          <div className="day-head" key={day}>
            <span />
            <span />
          </div>
        ))}
      </div>
      <div className="schedule-grid__body">
        <div className="time-gutter">
          {SKELETON_HOURS.map((hour) => (
            <div className="time-label" style={{ gridRow: `${hour * 2 + 1} / span 2` }} key={hour}>
              <span />
            </div>
          ))}
        </div>
        {SKELETON_DAYS.map((day) => (
          <div className="schedule-day" key={day}>
            {SKELETON_SLOTS.map((slot) => (
              <div className="schedule-slot" key={slot} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ScheduleErrorState() {
  return (
    <div className="schedule-state schedule-state--error" role="alert">
      <div>
        <h2>{scheduleCopy.scheduleError}</h2>
        <p>{scheduleCopy.scheduleErrorDetail}</p>
        <ScheduleRetry />
      </div>
    </div>
  );
}

export function WeekGrid({ room, days, userTimeZone, bookings }: WeekGridProps) {
  const grid = buildWeekGrid({ days, userTz: userTimeZone });
  const today = officeDateOf(nowUtc());
  const referenceColumn =
    grid.columns.find((column) => column.officeDate === today) ?? grid.columns[0];
  if (referenceColumn === undefined) throw new RangeError('weekly grid needs at least one day');

  return (
    <div className="schedule-grid" id="schedule-grid" data-testid="schedule-grid">
      <div className="schedule-grid__header">
        <div className="time-head" aria-hidden="true" />
        {grid.columns.map((column, index) => {
          const first = column.cells[0];
          if (first === undefined) return null;
          const isToday = column.officeDate === today;
          return (
            <div
              className={`day-head${index >= 5 ? ' day-head--weekend' : ''}${isToday ? ' day-head--today' : ''}`}
              key={column.officeDate}
            >
              <strong>{formatInZone(first.start, OFFICE_TZ, 'en', 'weekday')}</strong>
              <span className="tabular">
                {formatInZone(first.start, OFFICE_TZ, 'en', 'numericDate')}
              </span>
            </div>
          );
        })}
      </div>

      <div className="schedule-grid__body">
        <div className="time-gutter">
          {referenceColumn.cells
            .filter((cell) => cell.slotIndex % 2 === 0)
            .map((cell) => (
              <time
                className="time-label"
                dateTime={cell.start.toISOString()}
                style={{ gridRow: `${cell.slotIndex + 1} / span 2` }}
                key={cell.slotIndex}
              >
                {formatInZone(cell.start, userTimeZone, 'en', 'time')}
              </time>
            ))}
        </div>
        {grid.columns.map((column, index) => (
          <DayColumn
            column={column}
            bookings={bookings}
            userTimeZone={userTimeZone}
            weekend={index >= 5}
            today={column.officeDate === today}
            key={column.officeDate}
          />
        ))}

        {bookings.length === 0 ? (
          <div className="schedule-state schedule-state--empty">
            <div>
              <h2>{scheduleCopy.noBookings}</h2>
              <p>{scheduleCopy.roomIsFree(room.nameEn)}</p>
              <p>{scheduleCopy.chooseSlot}</p>
              <a className="empty-state-link" href="#schedule-grid">
                {scheduleCopy.newBooking}
              </a>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
