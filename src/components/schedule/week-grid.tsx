import { BookingCardButton } from '@/components/booking/booking-card-button';
import type { CancelTarget } from '@/components/booking/cancel-booking';
import { BookingComposer } from '@/components/booking/create-booking';
import { NewBookingButton } from '@/components/booking/new-booking-button';
import { SlotButton } from '@/components/booking/slot-button';
import { slotIsOpen, type DayOption } from '@/components/booking/types';
import { Icon } from '@/components/ui/icon';
import type { Room } from '@/contracts/rooms';
import type { ScheduleBooking } from '@/contracts/schedule';
import { overlaps } from '@/domain/overlap';
import {
  buildWeekGrid,
  durationMinutes,
  formatInZone,
  GRID_ROWS_PER_DAY,
  nowUtc,
  officeDateOf,
  OFFICE_TZ,
  SLOT_MIN,
  toOfficeLocal,
  type Locale,
  type OfficeDate,
  type WeekGridCell,
  type WeekGridColumn,
} from '@/domain/time';
import { getDictionary, localizedRoomName } from '@/i18n';

import { NowLine } from './now-line';
import { ScheduleRetry } from './schedule-retry';
import { officeDayLabels } from './week-navigation';

type WeekGridProps = {
  room: Room;
  days: readonly OfficeDate[];
  userTimeZone: string;
  bookings: readonly ScheduleBooking[];
  currentUserId: string;
  locale: Locale;
  emailUnconfirmed: boolean;
};

type GridSkeletonProps = {
  locale: Locale;
};

const SKELETON_DAYS = Array.from({ length: 7 }, (_, index) => index);
const SKELETON_SLOTS = Array.from({ length: GRID_ROWS_PER_DAY }, (_, index) => index);
const SKELETON_HOURS = Array.from({ length: GRID_ROWS_PER_DAY / 2 }, (_, index) => index);

/** Index of the first weekend column: Monday is 0, so Saturday and Sunday are 5 and 6. */
const FIRST_WEEKEND_DAY = 5;

/**
 * True when the office window opens or closes at the bottom edge of row `index` — 09:00 and
 * 19:00, the two boundaries D25 asks for. Read off `bookable` rather than off an hour, so
 * the rule lands wherever the window is and the grid keeps one source for both facts.
 */
function closesAtWindowEdge(cells: readonly WeekGridCell[], index: number): boolean {
  const row = cells[index];
  const below = cells[index + 1];
  return row !== undefined && below !== undefined && row.bookable !== below.bookable;
}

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
  // The glyph and nothing else: a series chip keeps the fill and the border of every other
  // chip, because own and other are what those two carry. A half-hour chip has no room for
  // it and goes without — the accessible name says "weekly" in every span (§18.3).
  const weekly = booking.seriesId !== null;
  const glyph = weekly && span >= 2;
  const className =
    `booking-card booking-card--span-${Math.min(span, 3)}` +
    `${own ? ' booking-card--own' : ''}${glyph ? ' booking-card--weekly' : ''}`;
  const style = { gridRow: `${slot + 1} / span ${span}` };
  const content = (
    <>
      {glyph ? <Icon name="repeat" size={13} className="booking-card__repeat" /> : null}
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
    const label = dict.schedule.bookingLabel(booking.title, booking.authorName, start, end, weekly);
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
    seriesFollowing: booking.seriesFollowing,
  };

  return (
    <BookingCardButton
      className={`${className} booking-card--mine`}
      style={style}
      label={dict.schedule.cancelableBookingLabel(booking.title, start, end, weekly)}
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
        const edge = closesAtWindowEdge(column.cells, cell.slotIndex);
        const shift =
          cell.userDateShift === 0 ? null : (
            <span
              className="date-shift"
              aria-label={dict.schedule.shiftedDayLabel(cell.userDateShift)}
            >
              {cell.userDateShift > 0 ? '+1' : '−1'}
            </span>
          );

        // A cell is a control only when booking it could succeed: taken, past and
        // out-of-hours cells stay inert markup, so the keyboard never stops on something the
        // server would refuse. The hours outside the window are the same cell, sunken: they
        // are what the office day is placed against, not something to click (D25).
        return slotIsOpen(slot) ? (
          <SlotButton
            day={dayIndex}
            slot={cell.slotIndex}
            edge={edge}
            label={dict.booking.bookSlot(day.label, slot.startLabel, slot.endLabel)}
            key={cell.slotIndex}
          >
            {shift}
          </SlotButton>
        ) : (
          <div
            className={`schedule-slot${cell.bookable ? '' : ' schedule-slot--closed'}${edge ? ' schedule-slot--edge' : ''}`}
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
  const labels = officeDayLabels(
    grid.columns.map((column) => column.officeDate),
    locale,
  );
  return grid.columns.map((column, index) => ({
    officeDate: column.officeDate,
    label: labels[index] ?? column.officeDate,
    slots: column.cells.map((cell) => ({
      startAt: cell.start.toISOString(),
      endAt: cell.end.toISOString(),
      startLabel: formatInZone(cell.start, userTimeZone, locale, 'time'),
      endLabel: formatInZone(cell.end, userTimeZone, locale, 'time'),
      free: !bookings.some((booking) =>
        overlaps(cell, { start: booking.startAt, end: booking.endAt }),
      ),
      future: cell.start.getTime() > now.getTime(),
      bookable: cell.bookable,
    })),
  }));
}

export function WeekGrid({
  room,
  days,
  userTimeZone,
  bookings,
  currentUserId,
  locale,
  emailUnconfirmed,
}: WeekGridProps) {
  const dict = getDictionary(locale);
  const roomName = localizedRoomName(room, locale);
  const grid = buildWeekGrid({ days, userTz: userTimeZone });
  const now = nowUtc();
  const today = officeDateOf(now);
  const referenceColumn =
    grid.columns.find((column) => column.officeDate === today) ?? grid.columns[0];
  if (referenceColumn === undefined) throw new RangeError('weekly grid needs at least one day');
  const options = dayOptions(grid, bookings, userTimeZone, now, locale);
  const hasFreeSlot = options.some((day) => day.slots.some(slotIsOpen));

  // A weekend is 48px of date unless it holds something, and that is decided here, once, from
  // the week the server already loaded (§9.2, D21): a column that widened when its first chip
  // arrived would move the whole grid under a reader who was pointing at a cell.
  const weekendHasBooking = (officeDate: string) =>
    bookings.some((booking) => officeDateOf(booking.startAt) === officeDate);
  const saturdayFull = weekendHasBooking(grid.columns[FIRST_WEEKEND_DAY]?.officeDate ?? '');
  const sundayFull = weekendHasBooking(grid.columns[FIRST_WEEKEND_DAY + 1]?.officeDate ?? '');
  const weekendCollapsed = [saturdayFull, sundayFull].map((full) => !full);

  return (
    <BookingComposer
      roomId={room.id}
      roomName={roomName}
      days={options}
      userTimeZone={userTimeZone}
      locale={locale}
      emailUnconfirmed={emailUnconfirmed}
    >
      <div
        className="schedule-grid"
        id="schedule-grid"
        data-testid="schedule-grid"
        data-saturday={saturdayFull ? 'full' : undefined}
        data-sunday={sundayFull ? 'full' : undefined}
      >
        <div className="schedule-grid__header">
          <div className="time-head" aria-hidden="true" />
          {grid.columns.map((column, index) => {
            const first = column.cells[0];
            if (first === undefined) return null;
            const isToday = column.officeDate === today;
            const weekend = index >= FIRST_WEEKEND_DAY;
            const collapsed = weekend && weekendCollapsed[index - FIRST_WEEKEND_DAY] === true;
            return (
              <div
                className={`day-head${weekend ? ' day-head--weekend' : ''}${collapsed ? ' day-head--collapsed' : ''}${isToday ? ' day-head--today' : ''}`}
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
                  // A label covers two rows, so the boundary it may sit on is the bottom
                  // edge of the second one — that is what carries the rule across the gutter.
                  className={`time-label${closesAtWindowEdge(referenceColumn.cells, cell.slotIndex + 1) ? ' time-label--edge' : ''}`}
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
                weekend={index >= FIRST_WEEKEND_DAY}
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
    </BookingComposer>
  );
}
