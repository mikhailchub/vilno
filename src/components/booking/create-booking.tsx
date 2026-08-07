'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import { Icon } from '@/components/ui/icon';
import { useToasts } from '@/components/ui/toast';
import { useResendVerification } from '@/components/verify/use-resend';
import type { CancelScope } from '@/contracts/booking';
import { errorEnvelopeSchema, type ErrorCode, type ErrorConflict } from '@/contracts/error-codes';
import { DURATION_MAX_MINUTES, TITLE_MAX_LENGTH } from '@/contracts/limits';
import { SERIES_OCCURRENCE_CHOICES } from '@/contracts/series';
import { seriesOccurrences } from '@/domain/series';
import {
  formatInZone,
  OFFICE_TZ,
  parseIsoInstant,
  SLOT_MIN,
  toOfficeLocal,
  type Locale,
} from '@/domain/time';
import { getDictionary } from '@/i18n';

import { CancelBookingDialog, requestCancelBooking, type CancelTarget } from './cancel-booking';
import { slotIsOpen, type DayOption } from './types';

/** How many consecutive cells one booking may cover (§5, invariant 3). */
const MAX_SLOTS = DURATION_MAX_MINUTES / SLOT_MIN;

/** How many weeks a new series repeats for unless the reader says otherwise: a month. */
const DEFAULT_SERIES_OCCURRENCES = 4;

/** Which cell the form is currently offering; `end` is the last cell included. */
interface Draft {
  readonly day: number;
  readonly start: number;
  readonly end: number;
}

// Behaviour only, never anything a component renders: the provider is not guaranteed to be
// in place when a nested client component is rendered on the server, so markup derived from
// this context can differ between the server pass and hydration. Values that decide markup
// travel as props from the grid instead.
interface Composer {
  /** Opens the form on one cell of the grid. */
  openSlot(day: number, slot: number): void;
  /** Opens it on the earliest free cell of the week, for the empty-state call to action. */
  openFirstFree(): void;
  /** Opens the cancel dialog on one of the actor's own, still-cancellable bookings. */
  openCancel(target: CancelTarget): void;
}

const ComposerContext = createContext<Composer | null>(null);

export function useComposer(): Composer | null {
  return useContext(ComposerContext);
}

function firstFreeSlot(day: DayOption | undefined): number {
  return day === undefined ? -1 : day.slots.findIndex(slotIsOpen);
}

/**
 * The last cell a booking starting at `start` may run to: it stops at the first taken cell,
 * at the end of the office window, or at four hours, whichever comes first. Offering only
 * these makes NOT_ALIGNED, DURATION_INVALID and OUTSIDE_WORKING_HOURS unreachable from the
 * interface — the server still checks all three, because the interface is not the guard.
 *
 * The walk stops at the first cell outside the working window as well, which since D25 is a
 * cell the column still draws: the grid is two hours wider than the window at each end.
 */
function lastReachableSlot(day: DayOption, start: number): number {
  let last = start;
  for (let index = start + 1; index < start + MAX_SLOTS && index < day.slots.length; index += 1) {
    const candidate = day.slots[index];
    if (candidate?.free !== true || !candidate.bookable) break;
    last = index;
  }
  return last;
}

/**
 * Holds the creation form for one room's week and hands every free cell of the grid a way to
 * open it. The grid itself stays a Server Component: only the cells that can be clicked and
 * the dialog they raise cross into the browser.
 */
export function BookingComposer({
  roomId,
  roomName,
  days,
  userTimeZone,
  locale,
  emailUnconfirmed = false,
  children,
}: {
  roomId: string;
  roomName: string;
  days: readonly DayOption[];
  /** The reader's own zone, for the times a refusal has to name (§6.1). */
  userTimeZone: string;
  locale: Locale;
  /** Invariant 11 is going to refuse this reader; the dialog says so instead of finding out. */
  emailUnconfirmed?: boolean;
  children: ReactNode;
}) {
  const dict = getDictionary(locale);
  const router = useRouter();
  const { push } = useToasts();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null);
  const [cancelPending, setCancelPending] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // The grid is a Server Component, so a change to it arrives by re-rendering it rather than
  // by patching the DOM: one render path, as everywhere else (§2.2).
  const refreshGrid = useCallback(() => {
    startTransition(() => router.refresh());
  }, [router]);

  const openSlot = useCallback((day: number, slot: number) => {
    setDraft({ day, start: slot, end: slot });
  }, []);

  const openFirstFree = useCallback(() => {
    const day = days.findIndex((candidate) => firstFreeSlot(candidate) >= 0);
    if (day < 0) return;
    const slot = firstFreeSlot(days[day]);
    setDraft({ day, start: slot, end: slot });
  }, [days]);

  const openCancel = useCallback((target: CancelTarget) => {
    setCancelError(null);
    setCancelTarget(target);
  }, []);

  const closeCancel = useCallback(() => {
    if (cancelPending) return;
    setCancelTarget(null);
    setCancelError(null);
  }, [cancelPending]);

  const confirmCancel = useCallback(
    async (scope: CancelScope) => {
      if (cancelTarget === null) return;
      setCancelPending(true);
      setCancelError(null);
      const outcome = await requestCancelBooking(cancelTarget.id, scope);
      setCancelPending(false);

      if (outcome.ok) {
        // The count the label promised is the count the toast reports: the reader chose a
        // scope that said how many, and the grid behind is refreshed either way.
        push(
          'success',
          scope === 'series'
            ? dict.booking.cancelledSeries(cancelTarget.seriesFollowing + 1)
            : dict.booking.cancelled(cancelTarget.title),
        );
        setCancelTarget(null);
        refreshGrid();
        return;
      }

      if (outcome.reason === 'unreachable') {
        setCancelError(dict.booking.unreachable);
        return;
      }

      setCancelError(dict.errors[outcome.code]);
      // Already gone, or no longer ours: either way the grid behind the dialog is stale.
      if (outcome.code === 'BOOKING_NOT_FOUND' || outcome.code === 'FORBIDDEN') {
        refreshGrid();
      }
    },
    [cancelTarget, push, refreshGrid, dict],
  );

  return (
    <ComposerContext.Provider value={{ openSlot, openFirstFree, openCancel }}>
      {children}
      {draft === null ? null : (
        <CreateBookingDialog
          roomId={roomId}
          roomName={roomName}
          days={days}
          draft={draft}
          userTimeZone={userTimeZone}
          locale={locale}
          emailUnconfirmed={emailUnconfirmed}
          onDraftChange={setDraft}
          onClose={() => setDraft(null)}
          onGridStale={refreshGrid}
          onCreated={(message) => {
            setDraft(null);
            push('success', message);
            refreshGrid();
          }}
        />
      )}
      {cancelTarget === null ? null : (
        <CancelBookingDialog
          target={cancelTarget}
          pending={cancelPending}
          error={cancelError}
          locale={locale}
          onConfirm={(scope) => void confirmCancel(scope)}
          onClose={closeCancel}
        />
      )}
    </ComposerContext.Provider>
  );
}

const FOCUSABLE = 'button:not(:disabled), select, input, a[href]';

/** A refusal that is about dates rather than about a field (§18.2). */
interface Refusal {
  readonly message: string;
  readonly dates: readonly ErrorConflict[];
}

function CreateBookingDialog({
  roomId,
  roomName,
  days,
  draft,
  userTimeZone,
  locale,
  emailUnconfirmed,
  onDraftChange,
  onClose,
  onCreated,
  onGridStale,
}: {
  roomId: string;
  roomName: string;
  days: readonly DayOption[];
  draft: Draft;
  userTimeZone: string;
  locale: Locale;
  emailUnconfirmed: boolean;
  onDraftChange: (draft: Draft) => void;
  onClose: () => void;
  onCreated: (message: string) => void;
  onGridStale: () => void;
}) {
  const dict = getDictionary(locale).booking;
  const errors = getDictionary(locale).errors;
  const verify = getDictionary(locale).verify;
  const schedule = getDictionary(locale).schedule;
  const { push } = useToasts();
  const resend = useResendVerification(locale);
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const startRef = useRef<HTMLSelectElement>(null);
  const endRef = useRef<HTMLSelectElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const refusalRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState('');
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<{ field: string; message: string } | null>(null);
  const [repeat, setRepeat] = useState(false);
  const [times, setTimes] = useState(DEFAULT_SERIES_OCCURRENCES);
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  // The dialog takes the focus when it opens and gives it back to whatever raised it, so a
  // keyboard user returns to the cell they were on rather than to the top of the grid.
  useEffect(() => {
    const opener = document.activeElement;
    titleRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  // A refused booking puts the focus on what has to change, not on the dialog as a whole.
  useEffect(() => {
    if (failure === null) return;
    const target =
      failure.field === 'title'
        ? titleRef.current
        : failure.field === 'startAt'
          ? startRef.current
          : failure.field === 'endAt'
            ? endRef.current
            : alertRef.current;
    target?.focus();
  }, [failure]);

  // A list of refused dates is not a field error and has no input to sit under, so the
  // focus goes to the list itself — the reader lands on what happened, and the next Tab is
  // the count they are most likely to lower.
  useEffect(() => {
    if (refusal !== null) refusalRef.current?.focus();
  }, [refusal]);

  const day = days[draft.day];
  const startSlot = day?.slots[draft.start];
  const endSlot = day?.slots[draft.end];
  if (day === undefined || startSlot === undefined || endSlot === undefined) return null;

  const lastReachable = lastReachableSlot(day, draft.start);
  const endChoices = day.slots
    .map((slot, index) => ({ slot, index }))
    .filter(({ index }) => index >= draft.start && index <= lastReachable);
  const startChoices = day.slots
    .map((slot, index) => ({ slot, index }))
    .filter(({ slot, index }) => slotIsOpen(slot) || index === draft.start);

  // Arrow functions, not declarations: a hoisted function would lose the narrowing above and
  // have to re-check three values TypeScript already knows are there.
  const chooseDay = (index: number) => {
    const slot = firstFreeSlot(days[index]);
    if (slot < 0) return;
    onDraftChange({ day: index, start: slot, end: slot });
  };

  const chooseStart = (index: number) => {
    // Keep the length the user picked where the new start still allows it.
    const wanted = index + (draft.end - draft.start);
    onDraftChange({
      day: draft.day,
      start: index,
      end: Math.min(wanted, lastReachableSlot(day, index)),
    });
  };

  // The whole series, worked out by the same function the server uses to create it, so the
  // summary line cannot promise dates the server would not write (§18.1).
  const anchorStart = parseIsoInstant(startSlot.startAt);
  const anchorEnd = parseIsoInstant(endSlot.endAt);
  const occurrences =
    anchorStart === null || anchorEnd === null
      ? null
      : seriesOccurrences({ startAt: anchorStart, endAt: anchorEnd }, times);
  const firstOccurrence = occurrences?.[0];
  const lastOccurrence = occurrences?.at(-1);
  const officeDate = (instant: Date) => formatInZone(instant, OFFICE_TZ, locale, 'numericDate');

  /** `25.08 · 10:00 — Delphi retro`: office date, the reader's own time, who is in the way. */
  const conflictLine = (conflict: ErrorConflict): string => {
    const instant = parseIsoInstant(conflict.startAt);
    return instant === null
      ? conflict.officeDate
      : dict.conflictLine(
          officeDate(instant),
          formatInZone(instant, userTimeZone, locale, 'time'),
          conflict.title ?? null,
        );
  };

  const refuseDates = (code: ErrorCode, conflicts: readonly ErrorConflict[]) => {
    const weekday = anchorStart === null ? 0 : toOfficeLocal(anchorStart).weekday;
    setRefusal({
      message:
        code !== 'SLOT_TAKEN'
          ? dict.seriesOutsideHours
          : conflicts.length === 0
            ? // The competitor cancelled between the failed insert and the second
              // pre-flight (§7, step 5). There is nothing to list, and nothing was booked.
              dict.seriesRace
            : dict.seriesTaken(conflicts.length, weekday),
      dates: conflicts,
    });
    if (code === 'SLOT_TAKEN') onGridStale();
  };

  const fail = (
    code: ErrorCode,
    fieldErrors: Record<string, string> | undefined,
    conflicts: readonly ErrorConflict[] | undefined,
  ) => {
    // Invariant 11 refused after all — the address was confirmed when this screen rendered
    // and is not now. The reader gets the sentence the disabled state would have carried,
    // never the code (§16.4).
    if (code === 'EMAIL_NOT_VERIFIED') {
      push('warning', verify.blocked);
      onGridStale();
      return;
    }

    // A refusal that names dates is shown as those dates. The two ways a series can be
    // refused look alike on purpose: to the reader they are alike — these dates, not those.
    if (conflicts !== undefined) {
      refuseDates(code, conflicts);
      return;
    }

    const [field = 'form'] = Object.keys(fieldErrors ?? {});
    setFailure({ field, message: errors[code] });
    // Someone else took the slot while the form was open: the grid behind the dialog is
    // already wrong, so it is refreshed even though this request failed.
    if (code === 'SLOT_TAKEN') onGridStale();
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFailure(null);
    setRefusal(null);
    setPending(true);

    try {
      const response = await fetch(repeat ? '/api/bookings/series' : '/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId,
          title,
          startAt: startSlot.startAt,
          endAt: endSlot.endAt,
          ...(repeat ? { occurrences: times } : {}),
        }),
      });

      if (response.ok) {
        onCreated(
          repeat
            ? dict.createdSeries(times)
            : dict.created(title.trim(), day.label, startSlot.startLabel, endSlot.endLabel),
        );
        return;
      }

      const parsed = errorEnvelopeSchema.safeParse(await response.json());
      if (parsed.success) {
        fail(parsed.data.error.code, parsed.data.error.fieldErrors, parsed.data.error.conflicts);
      } else {
        setFailure({ field: 'form', message: errors.INTERNAL_ERROR });
      }
    } catch {
      setFailure({ field: 'form', message: dict.unreachable });
    } finally {
      setPending(false);
    }
  };

  const keepFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || dialogRef.current === null) return;

    const stops = [...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
    if (edge === undefined || document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
  };

  const fieldError = (field: string) =>
    failure !== null && failure.field === field ? failure.message : null;

  // The limit is silent until it bites, so it announces itself over the last fifth of the
  // field and turns danger once typing has actually stopped (§9.2, D16).
  const showCounter = title.length >= Math.ceil(TITLE_MAX_LENGTH * 0.8);
  const titleDescribedBy =
    [
      showCounter ? `${headingId}-counter` : null,
      fieldError('title') === null ? null : `${headingId}-title`,
    ]
      .filter((id): id is string => id !== null)
      .join(' ') || undefined;

  return (
    <div className="dialog-backdrop" onKeyDown={keepFocus}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        ref={dialogRef}
      >
        <h2 id={headingId}>{dict.dialogTitle}</h2>
        {/* The whole draft in one line, so a mis-click is visible without reading three
            controls: the click already chose the room, the day and both ends. */}
        <p className="dialog__draft tabular">
          {roomName} · {day.label} · {startSlot.startLabel}–{endSlot.endLabel}
        </p>

        <form className="dialog-form" onSubmit={submit} noValidate>
          {/* Title first, and so the focus lands on it: it is the only value the user has to
              supply. Day and time are answers the click already gave and sit below it as
              detail to confirm (§9.2, D15). */}
          <label className="dialog-field">
            {dict.title}
            <input
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={dict.titlePlaceholder}
              maxLength={TITLE_MAX_LENGTH}
              disabled={pending}
              ref={titleRef}
              aria-describedby={titleDescribedBy}
            />
            {showCounter ? (
              <span
                className={`field-counter tabular${title.length >= TITLE_MAX_LENGTH ? ' field-counter--full' : ''}`}
                id={`${headingId}-counter`}
              >
                {title.length}/{TITLE_MAX_LENGTH}
              </span>
            ) : null}
            {fieldError('title') === null ? null : (
              <span className="field-error" id={`${headingId}-title`}>
                {fieldError('title')}
              </span>
            )}
          </label>

          {/* Above the day and the time rather than below them: repeating changes what the
              whole form means, so it cannot sit under the fields it governs (§18.1). */}
          <div className="repeat-control">
            <label className="repeat-toggle">
              <input
                type="checkbox"
                checked={repeat}
                onChange={(event) => {
                  setRepeat(event.target.checked);
                  // A list of Tuesdays means nothing once this is one booking again.
                  setRefusal(null);
                }}
                disabled={pending}
              />
              <span className="repeat-toggle__box" aria-hidden="true">
                {repeat ? <Icon name="check" size={11} /> : null}
              </span>
              {dict.repeatWeekly}
            </label>

            {repeat ? (
              <div className="repeat-detail">
                <label className="repeat-detail__count">
                  {dict.times}
                  <select
                    value={times}
                    onChange={(event) => setTimes(Number(event.target.value))}
                    disabled={pending}
                  >
                    {SERIES_OCCURRENCE_CHOICES.map((count) => (
                      <option value={count} key={count}>
                        {count}
                      </option>
                    ))}
                  </select>
                </label>
                {/* The weekday, the first date and the last one: the two facts a reader
                    cannot work out in their head. Derived on every change, never stored. */}
                {firstOccurrence === undefined || lastOccurrence === undefined ? null : (
                  <span className="repeat-detail__summary tabular">
                    {dict.seriesSummary(
                      schedule.dayName(toOfficeLocal(firstOccurrence.startAt).weekday),
                      officeDate(firstOccurrence.startAt),
                      officeDate(lastOccurrence.startAt),
                    )}
                  </span>
                )}
              </div>
            ) : null}
          </div>

          <label className="dialog-field">
            {dict.day}
            <select
              value={draft.day}
              onChange={(event) => chooseDay(Number(event.target.value))}
              disabled={pending}
            >
              {days.map((option, index) => {
                const full = firstFreeSlot(option) < 0;
                return (
                  <option
                    value={index}
                    key={option.officeDate}
                    disabled={full && index !== draft.day}
                  >
                    {full ? dict.dayFull(option.label) : option.label}
                  </option>
                );
              })}
            </select>
          </label>

          <div className="dialog-row">
            <label className="dialog-field">
              {dict.from}
              <select
                value={draft.start}
                onChange={(event) => chooseStart(Number(event.target.value))}
                disabled={pending}
                ref={startRef}
                aria-describedby={fieldError('startAt') === null ? undefined : `${headingId}-start`}
              >
                {startChoices.map(({ slot, index }) => (
                  <option value={index} key={slot.startAt}>
                    {slot.startLabel}
                  </option>
                ))}
              </select>
              {fieldError('startAt') === null ? null : (
                <span className="field-error" id={`${headingId}-start`}>
                  {fieldError('startAt')}
                </span>
              )}
            </label>

            <label className="dialog-field">
              {dict.to}
              <select
                value={draft.end}
                onChange={(event) => onDraftChange({ ...draft, end: Number(event.target.value) })}
                disabled={pending}
                ref={endRef}
                aria-describedby={fieldError('endAt') === null ? undefined : `${headingId}-end`}
              >
                {endChoices.map(({ slot, index }) => (
                  <option value={index} key={slot.endAt}>
                    {slot.endLabel}
                  </option>
                ))}
              </select>
              {fieldError('endAt') === null ? null : (
                <span className="field-error" id={`${headingId}-end`}>
                  {fieldError('endAt')}
                </span>
              )}
            </label>
          </div>

          {fieldError('form') === null ? null : (
            <p className="form-error" role="alert" tabIndex={-1} ref={alertRef}>
              {fieldError('form')}
            </p>
          )}

          {/* Inside the dialog and above the buttons, because a list is not a toast: the
              draft survives, and the reader lowers the count or moves the time from here. */}
          {refusal === null ? null : (
            <div className="series-refusal" role="alert" tabIndex={-1} ref={refusalRef}>
              <p className="series-refusal__text">{refusal.message}</p>
              {refusal.dates.length === 0 ? null : (
                <ul className="series-refusal__dates tabular">
                  {refusal.dates.map((conflict) => (
                    <li key={conflict.officeDate}>{conflictLine(conflict)}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* A disabled control in this product always has the reason for the disabling
              beside it. No box and no icon: the band above is already carrying both, and a
              second warning surface in the same view would be one too many (§16.4). */}
          {emailUnconfirmed ? (
            <p className="verify-block">
              {verify.blocked}{' '}
              {resend.remaining === null ? (
                <button
                  className="verify-block__action"
                  type="button"
                  onClick={resend.resend}
                  disabled={resend.pending}
                >
                  {verify.blockedAction}
                </button>
              ) : (
                <span className="tabular">{verify.band.cooldown(resend.remaining)}</span>
              )}
            </p>
          ) : null}

          <div className="dialog-actions">
            <button className="ghost-button" type="button" onClick={onClose} disabled={pending}>
              {dict.cancel}
            </button>
            <button
              className={`primary-button${emailUnconfirmed ? ' primary-button--blocked' : ''}`}
              type="submit"
              disabled={pending || emailUnconfirmed}
            >
              {/* A button that creates eight rows says eight. */}
              {pending ? dict.submitting : repeat ? dict.submitSeries(times) : dict.submit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
