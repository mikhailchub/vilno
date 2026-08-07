import { expect, test, type Page } from '@playwright/test';

// The whole product in one pass, twice, in two zones that are never the office zone (§10):
// registration, the grid, week navigation, creation, a reload, "My bookings", the way back
// into the schedule, and cancellation. Each smoke spec before this one owns one step of it
// and stops there; this is the only test that asserts the steps still join up.
//
// The zone comes from `test.use({ timezoneId })` and never from `TZ`: the page reads the
// browser's `Intl`, and a Node-level `TZ` would move the server's clock instead — the one
// thing that must not move (§6.1).
const ZONES = [
  {
    // Kyiv is one hour ahead of Berlin all year: both follow the EU rules, so the drawn band
    // opens at 06:00 for this reader whatever the season — 07:00 office time (D25).
    id: 'Europe/Berlin',
    firstSlotLabel: /^06:00$/,
  },
  {
    // Los Angeles is normally ten hours behind Kyiv, which puts the top of the band on the
    // evening before — the negative `userDateShift` of §6.1. In the two windows a year where
    // the US has changed clocks and the EU has not, it is nine, and the band opens an hour
    // later instead. Both are correct; a fixed 21:00 would be a test that fails every March.
    id: 'America/Los_Angeles',
    firstSlotLabel: /^(?:21|22):00$/,
  },
] as const;

const PASSWORD = 'no-man-is-my-name';

/** §9.3's own phone check: the page itself never scrolls sideways at 390px. */
async function expectNoPageOverflowAt390px(page: Page): Promise<void> {
  const restore = page.viewportSize() ?? { width: 1280, height: 720 };
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth === document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.setViewportSize(restore);
}

/** Registration, through the form, as a reader who has never been here before. */
async function register(page: Page): Promise<void> {
  await page.goto('/register');
  await page.getByLabel('Name').fill('Eumaeus the Swineherd');
  await page.getByLabel('Email').fill(`lifecycle-${crypto.randomUUID()}@example.test`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/rooms\/[0-9a-f-]+$/);
}

/**
 * What an unconfirmed reader meets when they click a free cell (§14, no. 6): the dialog still
 * opens — finding out you cannot book after filling a form is worse than finding out inside
 * it — and the sentence that disables the primary sits next to it. Needs a week with a free
 * future cell in it, so it is called from one.
 */
async function expectBookingBlocked(page: Page): Promise<void> {
  await page.locator('button.schedule-slot').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.verify-block')).toContainText('Confirm your email first.');
  await expect(dialog.getByRole('button', { name: 'Create booking' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
}

/**
 * Confirming the address from the band the new account lands on. The link is in the
 * interface and never in a log, so this is the reader's own route: one click to the card,
 * one click to confirm, and the band is gone when the grid comes back.
 */
async function confirmEmailFromBand(page: Page): Promise<void> {
  const band = page.locator('.verify-band');
  await expect(band).toBeVisible();
  // The band is the widest thing band one has ever carried; it wraps rather than scrolls.
  await expectNoPageOverflowAt390px(page);

  await band.getByRole('link', { name: 'Open the link' }).click();
  await expect(page).toHaveURL(/\/verify\?token=/);
  await page.getByRole('button', { name: 'Confirm' }).click();

  await expect(page).toHaveURL(/\/rooms\/[0-9a-f-]+/);
  await expect(page.locator('.toast', { hasText: 'Email confirmed.' })).toBeVisible();
  await expect(page.locator('.verify-band')).toHaveCount(0);
}

/**
 * Two weeks on from today, reached the way a reader reaches it. Nothing is seeded that far
 * ahead in Ithaca, so every cell of the week is free and the run cannot collide with the
 * demo data or with the run before it.
 */
async function twoWeeksAhead(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Next week' }).click();
  await expect(page).toHaveURL(/week=\d{4}-W\d{2}/);
  const firstWeek = new URL(page.url()).searchParams.get('week');

  await page.getByRole('link', { name: 'Next week' }).click();
  await expect(page).not.toHaveURL(`week=${firstWeek}`);
  await expect(page).toHaveURL(/week=\d{4}-W\d{2}/);
}

/** Books the earliest free cell on screen and returns the title it was given. */
async function bookFirstFreeSlot(page: Page, title: string): Promise<void> {
  const firstFree = page.locator('button.schedule-slot').first();
  const slotLabel = await firstFree.getAttribute('aria-label');
  const slot = /^Book (.+), (\d{2}:\d{2})–(\d{2}:\d{2})$/.exec(slotLabel ?? '');
  expect(slot, `unexpected slot label: ${slotLabel}`).not.toBeNull();
  const [, day, start, end] = slot!;

  await firstFree.click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // The click is the answer to three of the four questions the form asks.
  await expect(dialog.getByLabel('Day').locator('option:checked')).toHaveText(day!);
  await expect(dialog.getByLabel('From').locator('option:checked')).toHaveText(start!);
  await expect(dialog.getByLabel('To').locator('option:checked')).toHaveText(end!);

  await dialog.getByLabel('Title').fill(title);
  await dialog.getByRole('button', { name: 'Create booking' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.toast', { hasText: title })).toContainText(
    `on ${day}, ${start}–${end}`,
  );
}

for (const zone of ZONES) {
  test.describe(`the whole route, read from ${zone.id}`, () => {
    test.use({ timezoneId: zone.id });

    test('registers, books, reloads, finds the booking in the list and cancels it', async ({
      page,
    }) => {
      const consoleProblems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'warning' || message.type() === 'error') {
          consoleProblems.push(`${message.type()}: ${message.text()}`);
        }
      });
      page.on('pageerror', (error) => consoleProblems.push(`pageerror: ${error.message}`));

      const title = `Swineherd's council ${crypto.randomUUID().slice(0, 8)}`;

      // 1. Registration signs the new account in and drops it straight on a schedule; no
      //    cookie is planted first, so the zone bootstrap of §6.4 runs for real.
      await register(page);
      const roomPath = new URL(page.url()).pathname;
      await expect(page.getByRole('heading', { name: 'Ithaca' })).toBeVisible();

      // 1b. Booking is the one thing closed to an unconfirmed account, and confirming is a
      //     click away from the screen that says so. The refusal is checked on a week that
      //     has free cells in it whatever the hour this suite runs at.
      await twoWeeksAhead(page);
      await expectBookingBlocked(page);
      await confirmEmailFromBand(page);

      // 2. The grid is the office week drawn in the reader's own zone.
      await expect(page.locator('[data-timezone-state="resolved"]')).toContainText(zone.id);
      await expect(page.locator('.time-label').first()).toHaveText(zone.firstSlotLabel);
      await expect(page.locator('.time-label')).toHaveCount(14);
      await expect(page.locator('.schedule-slot')).toHaveCount(196);
      await expectNoPageOverflowAt390px(page);

      // 3. Week navigation, then a booking on a week nothing else has touched.
      await twoWeeksAhead(page);
      const bookedWeek = new URL(page.url()).searchParams.get('week');
      await expect(page.locator('[data-timezone-state="resolved"]')).toContainText(zone.id);

      // Anything the browser navigates away from loses this flag: it is the check that the
      // new booking arrives by router.refresh() and not by a page load (§2.2).
      await page.evaluate(() => {
        (window as Window & { __stayedOnPage?: boolean }).__stayedOnPage = true;
      });
      await bookFirstFreeSlot(page, title);
      await expect(page.locator('.booking-card', { hasText: title })).toBeVisible();
      expect(
        await page.evaluate(
          () => (window as Window & { __stayedOnPage?: boolean }).__stayedOnPage === true,
        ),
      ).toBe(true);

      // 4. A reload is the oldest regression in this project: the session has to survive it,
      //    and so does the booking, because one was written and the other was stored.
      await page.reload();
      await expect(page).toHaveURL(new RegExp(`week=${bookedWeek}`));
      await expect(page.getByRole('heading', { name: 'Ithaca' })).toBeVisible();
      await expect(page.locator('.booking-card', { hasText: title })).toBeVisible();

      // 5. The same booking, from the other destination in the header.
      await page.getByRole('link', { name: 'My bookings' }).click();
      await expect(page).toHaveURL(/\/my-bookings$/);
      const row = page.locator('.my-booking-row', { hasText: title });
      await expect(row).toBeVisible();
      await expect(row).toContainText('Ithaca');
      await expectNoPageOverflowAt390px(page);

      // 6. And the row is a way back into the schedule: the right room, on the right week.
      await row.getByRole('link').click();
      await expect(page).toHaveURL(new RegExp(`^.*${roomPath}\\?week=${bookedWeek}$`));
      await expect(page.getByRole('heading', { name: 'Ithaca' })).toBeVisible();

      // 7. Cancellation is deliberate: the card opens a dialog, the dialog names what is
      //    about to go, and only its danger button ends the booking.
      const card = page.locator('.booking-card', { hasText: title });
      await expect(card).toBeVisible();
      await card.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText(title);
      await expect(dialog).toContainText('Ithaca');
      await dialog.getByRole('button', { name: 'Cancel booking' }).click();

      await expect(dialog).toHaveCount(0);
      await expect(page.locator('.toast', { hasText: `Cancelled "${title}"` })).toBeVisible();
      await expect(page.locator('.booking-card', { hasText: title })).toHaveCount(0);

      // 8. Gone from the database, not only from the DOM — on both screens.
      await page.reload();
      await expect(page.locator('.booking-card', { hasText: title })).toHaveCount(0);
      await page.goto('/my-bookings');
      await expect(page.locator('.my-booking-row', { hasText: title })).toHaveCount(0);

      expect(consoleProblems).toEqual([]);
    });
  });
}

test.describe('when the backend stops answering', () => {
  test.use({ timezoneId: ZONES[0].id });

  test('both mutations say so and stay retryable instead of going blank', async ({ page }) => {
    // Console errors are not asserted here the way they are above: a request the test itself
    // aborted is reported by the browser as a failed resource, and that noise is the point of
    // the scenario. An uncaught exception is a different thing entirely — that is the blank
    // screen this test exists to rule out, so it is still collected.
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    // One switch for the whole API, flipped as the scenario needs it: the alternative is
    // routing and unrouting four times and hoping the handlers unwind in the right order.
    let backendDown = true;
    await page.route(
      (url) => url.pathname.startsWith('/api/bookings'),
      (route) => (backendDown ? route.abort('failed') : route.continue()),
    );

    const title = `Storm at sea ${crypto.randomUUID().slice(0, 8)}`;
    await register(page);
    await confirmEmailFromBand(page);
    await expect(page.locator('[data-timezone-state="resolved"]')).toContainText(ZONES[0].id);
    await twoWeeksAhead(page);

    // Creation, with nothing at the other end.
    await page.locator('button.schedule-slot').first().click();
    const createDialog = page.getByRole('dialog');
    await createDialog.getByLabel('Title').fill(title);
    await createDialog.getByRole('button', { name: 'Create booking' }).click();

    await expect(createDialog.locator('.form-error')).toHaveText(
      'Vilno could not be reached. Please try again.',
    );
    // Still a form, still a grid, still a session: the failure is one sentence inside a
    // page that otherwise did not move.
    await expect(createDialog.getByRole('button', { name: 'Create booking' })).toBeEnabled();
    await expect(page.getByTestId('schedule-grid')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ithaca' })).toBeVisible();

    // The retry is the same button, and the backend coming back is all it was waiting for.
    backendDown = false;
    await createDialog.getByRole('button', { name: 'Create booking' }).click();
    await expect(createDialog).toHaveCount(0);
    const card = page.locator('.booking-card', { hasText: title });
    await expect(card).toBeVisible();

    // Cancellation, with nothing at the other end. This is the path that used to hang: a
    // rejected fetch left the dialog on "Cancelling…" with both buttons disabled for good.
    backendDown = true;
    await card.click();
    const cancelDialog = page.getByRole('dialog');
    await cancelDialog.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(cancelDialog.locator('.form-error')).toHaveText(
      'Vilno could not be reached. Please try again.',
    );
    await expect(cancelDialog.getByRole('button', { name: 'Cancel booking' })).toBeEnabled();
    await expect(page.getByTestId('schedule-grid')).toBeVisible();

    backendDown = false;
    await cancelDialog.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(cancelDialog).toHaveCount(0);
    await expect(page.locator('.toast', { hasText: `Cancelled "${title}"` })).toBeVisible();
    await expect(page.locator('.booking-card', { hasText: title })).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });
});
