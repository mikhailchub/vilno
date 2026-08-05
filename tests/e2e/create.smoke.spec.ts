import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const DEMO_EMAIL = 'odysseus@vilno.test';
const DEMO_PASSWORD = 'wine-dark-sea-2026';
const USER_TZ = 'Europe/Berlin';

// A far-future week drawn per run. The suite books for real against a live database that
// keeps what earlier runs wrote, so a fixed week would slowly fill up; the scenario also
// takes whichever cell is still free rather than a fixed one.
const week = `${2035 + Math.floor(Math.random() * 8)}-W${String(10 + Math.floor(Math.random() * 30)).padStart(2, '0')}`;
const title = `Homecoming ${crypto.randomUUID().slice(0, 8)}`;

async function signIn(context: BrowserContext, page: Page): Promise<string> {
  await page.goto('/login');
  await context.addCookies([{ name: 'tz', value: USER_TZ, url: new URL(page.url()).origin }]);
  await page.getByLabel('Email').fill(DEMO_EMAIL);
  await page.getByLabel('Password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/rooms\/[0-9a-f-]+/);
  return new URL(page.url()).pathname;
}

test.describe('creating a booking', () => {
  test.use({ timezoneId: USER_TZ });

  test('books a free slot and shows it in the grid without a reload', async ({ context, page }) => {
    const consoleProblems: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'warning' || message.type() === 'error') {
        consoleProblems.push(`${message.type()}: ${message.text()}`);
      }
    });
    page.on('pageerror', (error) => consoleProblems.push(`pageerror: ${error.message}`));

    const roomPath = await signIn(context, page);
    await page.goto(`${roomPath}?week=${week}`);
    await expect(page.locator('[data-timezone-state="resolved"]')).toContainText(USER_TZ);

    // The whole week is ahead of the server clock, so every cell that is still free is a
    // control; taken ones stay inert markup.
    const firstFree = page.locator('button.schedule-slot').first();
    const slotLabel = await firstFree.getAttribute('aria-label');
    const slot = /^Book (.+), (\d{2}:\d{2})–(\d{2}:\d{2})$/.exec(slotLabel ?? '');
    expect(slot, `unexpected slot label: ${slotLabel}`).not.toBeNull();
    const [, day, start, end] = slot!;

    await firstFree.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Ithaca');
    await expect(dialog.getByLabel('Day').locator('option:checked')).toHaveText(day!);
    await expect(dialog.getByLabel('From').locator('option:checked')).toHaveText(start!);
    await expect(dialog.getByLabel('To').locator('option:checked')).toHaveText(end!);

    // Anything the browser navigates away from loses this flag: it is the check that the new
    // booking arrives by router.refresh() and not by a page load (§2.2).
    await page.evaluate(() => {
      (window as Window & { __stayedOnPage?: boolean }).__stayedOnPage = true;
    });

    await dialog.getByLabel('Title').fill(title);
    await dialog.getByRole('button', { name: 'Create booking' }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.toast', { hasText: title })).toContainText(
      `on ${day}, ${start}–${end}`,
    );

    const card = page.locator('.booking-card', { hasText: title });
    await expect(card).toBeVisible();
    // Own bookings are the interactive, cancellable form of the card (§9.3): a different
    // accessible name from a booking made by someone else.
    await expect(card).toHaveAttribute(
      'aria-label',
      `${title}, your booking, ${start} to ${end}. Press to cancel.`,
    );
    // The cell that was clicked is now taken, so it is no longer a control.
    await expect(page.locator(`button.schedule-slot[aria-label="${slotLabel}"]`)).toHaveCount(0);

    expect(
      await page.evaluate(
        () => (window as Window & { __stayedOnPage?: boolean }).__stayedOnPage === true,
      ),
    ).toBe(true);

    // And it is really stored, not only rendered: a fresh load of the same week has it.
    await page.reload();
    await expect(page.locator('.booking-card', { hasText: title })).toBeVisible();

    expect(consoleProblems).toEqual([]);
  });
});
