import { BookingCardButton } from '@/components/booking/booking-card-button';
import type { CancelTarget } from '@/components/booking/cancel-booking';
import { BookingComposer } from '@/components/booking/create-booking';
import { NewBookingButton } from '@/components/booking/new-booking-button';
import { SlotButton } from '@/components/booking/slot-button';
import type { DayOption } from '@/components/booking/types';
import type { Room } from '@/contracts/rooms';
import type { ScheduleBooking } from '@/contracts/schedule';
import { overlaps } from '@/domain/overlap';
import {
  buildWeekGrid,
  durationMinutes,
  formatInZone,
  nowUtc,
  officeDateOf,
  OFFICE_TZ,
  SLOT_MIN,
  toOfficeLocal,
  type Locale,
  type OfficeDate,
  type WeekGridColumn,
} from '@/domain/time';
import { getDictionary, localizedRoomName } from '@/i18n';

import { DayViewFrame } from './day-view-frame';
import { NowLine } from './now-line';
import { ScheduleRetry } from './schedule-retry';

type WeekGridProps = {
  room: Room;
  days: readonly OfficeDate[];
  userTimeZone: string;
  bookings: readonly ScheduleBooking[];
  currentUserId: string;
  locale: Locale;
};

type GridSkeletonProps = {
  locale: Locale;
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
  roomName,
  dayLabel,
  currentUserId,
  now,
  locale,
}: {
  booking: ScheduleBooking;
  slot: number;
  span: number;
  userTimeZone: string;
  roomName: string;
  dayLabel: string;
  currentUserId: string;
  now: Date;
  locale: Locale;
}) {
  const dict = getDictionary(locale);
  const start = formatInZone(booking.startAt, userTimeZone, locale, 'time');
  const end = formatInZone(booking.endAt, userTimeZone, locale, 'time');
  // Own vs. someone else's is a fill the reader tells apart without hovering (§9.3); whether
  // the booking can still be cancelled is a separate, narrower question decided below.
  const own = booking.userId === currentUserId;
  const className = `booking-card booking-card--span-${Math.min(span, 3)}${own ? ' booking-card--own' : ''}`;
  const style = { gridRow: `${slot + 1} / span ${span}` };
  const content = (
    <>
      <strong>{booking.title}</strong>
      {span >= 2 ? (
        <span className="booking-card__meta tabular">
          {booking.authorName} · {start}–{end}
        </span>
      ) : null}
    </>
  );

  // Only an own booking that has not ended yet can be cancelled (§5): the same predicate
  // that puts it in the "upcoming" section of /my-bookings decides the button here.
  const cancelable = own && booking.endAt.getTime() > now.getTime();
  if (!cancelable) {
    const label = dict.schedule.bookingLabel(booking.title, booking.authorName, start, end);
    return (
      <article className={className} style={style} aria-label={label} title={label}>
        {content}
      </article>
    );
  }

  const target: CancelTarget = {
    id: booking.id,
    title: booking.title,
    roomName,
    dayLabel,
    userStart: start,
    userEnd: end,
    userTimeZone,
    officeStart: formatInZone(booking.startAt, OFFICE_TZ, locale, 'time'),
    officeEnd: formatInZone(booking.endAt, OFFICE_TZ, locale, 'time'),
  };

  return (
    <BookingCardButton
      className={`${className} booking-card--mine`}
      style={style}
      label={dict.schedule.cancelableBookingLabel(booking.title, start, end)}
      target={target}
    >
      {content}
    </BookingCardButton>
  );
}

function DayColumn({
  column,
  day,
  dayIndex,
  bookings,
  userTimeZone,
  roomName,
  currentUserId,
  now,
  weekend,
  today,
  locale,
}: {
  column: WeekGridColumn;
  day: DayOption;
  dayIndex: number;
  bookings: readonly ScheduleBooking[];
  userTimeZone: string;
  roomName: string;
  currentUserId: string;
  now: Date;
  weekend: boolean;
  today: boolean;
  locale: Locale;
}) {
  const dict = getDictionary(locale);
  return (
    <div
      className={`schedule-day${weekend ? ' schedule-day--weekend' : ''}${today ? ' schedule-day--today' : ''}${column.cells[0]?.userDateShift !== 0 ? ' schedule-day--shifted' : ''}`}
    >
      {column.cells.map((cell) => {
        const slot = day.slots[cell.slotIndex];
        const shift =
          cell.userDateShift === 0 ? null : (
            <span
              className="date-shift"
              aria-label={dict.schedule.shiftedDayLabel(cell.userDateShift)}
            >
              {cell.userDateShift > 0 ? '+1' : '−1'}
            </span>
          );

        // A cell is a control only when booking it could succeed: taken and past cells stay
        // inert markup, so the keyboard never stops on something the server would refuse.
        return slot !== undefined && slot.free && slot.future ? (
          <SlotButton
            day={dayIndex}
            slot={cell.slotIndex}
            label={dict.booking.bookSlot(day.label, slot.startLabel, slot.endLabel)}
            key={cell.slotIndex}
          >
            {shift}
          </SlotButton>
        ) : (
          <div
            className="schedule-slot"
            style={{ gridRow: cell.slotIndex + 1 }}
            key={cell.slotIndex}
          >
            {shift}
          </div>
        );
      })}
      {bookings.map((booking) => {
        const placement = bookingPlacement(booking, column);
        return placement === null ? null : (
          <BookingCard
            booking={booking}
            slot={placement.slot}
            span={placement.span}
            userTimeZone={userTimeZone}
            roomName={roomName}
            dayLabel={day.label}
            currentUserId={currentUserId}
            now={now}
            locale={locale}
            key={booking.id}
          />
        );
      })}
      {today ? <NowLine officeDate={column.officeDate} /> : null}
    </div>
  );
}

export function GridSkeleton({ locale }: GridSkeletonProps) {
  const label = getDictionary(locale).schedule.preparingSchedule;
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

export function ScheduleErrorState({ locale }: { locale: Locale }) {
  const dict = getDictionary(locale);
  return (
    <div className="schedule-state schedule-state--error" role="alert">
      <div>
        <h2>{dict.schedule.scheduleError}</h2>
        <p>{dict.schedule.scheduleErrorDetail}</p>
        <ScheduleRetry label={dict.schedule.tryAgain} />
      </div>
    </div>
  );
}

/**
 * The week as the creation form needs it: every cell with its instants already resolved,
 * whether a booking covers it, and whether it is still ahead of the server clock. Doing it
 * here keeps the browser out of time arithmetic entirely (§6.1).
 */
function dayOptions(
  grid: ReturnType<typeof buildWeekGrid>,
  bookings: readonly ScheduleBooking[],
  userTimeZone: string,
  now: Date,
  locale: Locale,
): DayOption[] {
  const dict = getDictionary(locale);
  return grid.columns.map((column) => {
    const first = column.cells[0];
    return {
      officeDate: column.officeDate,
      label:
        first === undefined
          ? column.officeDate
          : `${dict.schedule.dayName(toOfficeLocal(first.start).weekday)} ${formatInZone(first.start, OFFICE_TZ, locale, 'numericDate')}`,
      slots: column.cells.map((cell) => ({
        startAt: cell.start.toISOString(),
        endAt: cell.end.toISOString(),
        startLabel: formatInZone(cell.start, userTimeZone, locale, 'time'),
        endLabel: formatInZone(cell.end, userTimeZone, locale, 'time'),
        free: !bookings.some((booking) =>
          overlaps(cell, { start: booking.startAt, end: booking.endAt }),
        ),
        future: cell.start.getTime() > now.getTime(),
      })),
    };
  });
}

export function WeekGrid({
  room,
  days,
  userTimeZone,
  bookings,
  currentUserId,
  locale,
}: WeekGridProps) {
  const dict = getDictionary(locale);
  const roomName = localizedRoomName(room, locale);
  const grid = buildWeekGrid({ days, userTz: userTimeZone });
  const now = nowUtc();
  const today = officeDateOf(now);
  const referenceColumn =
    grid.columns.find((column) => column.officeDate === today) ?? grid.columns[0];
  if (referenceColumn === undefined) throw new RangeError('weekly grid needs at least one day');
  const todayIndex = grid.columns.findIndex((column) => column.officeDate === today);
  const options = dayOptions(grid, bookings, userTimeZone, now, locale);
  const hasFreeSlot = options.some((day) => day.slots.some((slot) => slot.free && slot.future));

  return (
    <BookingComposer roomId={room.id} roomName={roomName} days={options} locale={locale}>
      <DayViewFrame
        days={options}
        initialDayIndex={todayIndex >= 0 ? todayIndex : 0}
        locale={locale}
      >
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
                  <strong>{dict.schedule.dayName(toOfficeLocal(first.start).weekday)}</strong>
                  <span className="tabular">
                    {formatInZone(first.start, OFFICE_TZ, locale, 'numericDate')}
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
                    {formatInZone(cell.start, userTimeZone, locale, 'time')}
                  </time>
                ))}
            </div>
            {grid.columns.map((column, index) => {
              const day = options[index];
              return day === undefined ? null : (
                <DayColumn
                  column={column}
                  day={day}
                  dayIndex={index}
                  bookings={bookings}
                  userTimeZone={userTimeZone}
                  roomName={roomName}
                  currentUserId={currentUserId}
                  now={now}
                  weekend={index >= 5}
                  today={column.officeDate === today}
                  locale={locale}
                  key={column.officeDate}
                />
              );
            })}

            {bookings.length === 0 ? (
              <div className="schedule-state schedule-state--empty">
                <div>
                  <h2>{dict.schedule.noBookings}</h2>
                  <p>{dict.schedule.roomIsFree(roomName)}</p>
                  <p>{dict.schedule.chooseSlot}</p>
                  <NewBookingButton
                    className="empty-state-link"
                    hasFreeSlot={hasFreeSlot}
                    label={hasFreeSlot ? dict.booking.newBooking : dict.booking.weekFullyBooked}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </DayViewFrame>
    </BookingComposer>
  );
}
