import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const DEMO_EMAIL = 'odysseus@vilno.test';
const DEMO_PASSWORD = 'wine-dark-sea-2026';
const USER_TZ = 'Europe/Berlin';

// A far-future week drawn per run, same rationale as create.smoke.spec.ts: the suite books
// for real against a live database that keeps what earlier runs wrote.
const week = `${2035 + Math.floor(Math.random() * 8)}-W${String(10 + Math.floor(Math.random() * 30)).padStart(2, '0')}`;
const title = `Debrief ${crypto.randomUUID().slice(0, 8)}`;

async function signIn(context: BrowserContext, page: Page): Promise<string> {
  await page.goto('/login');
  await context.addCookies([{ name: 'tz', value: USER_TZ, url: new URL(page.url()).origin }]);
  await page.getByLabel('Email').fill(DEMO_EMAIL);
  await page.getByLabel('Password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/rooms\/[0-9a-f-]+/);
  return new URL(page.url()).pathname;
}

test.describe('cancelling a booking', () => {
  test.use({ timezoneId: USER_TZ });

  test('confirming the dialog clears the booking from the grid without a reload', async ({
    context,
    page,
  }) => {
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

    const firstFree = page.locator('button.schedule-slot').first();
    const slotLabel = await firstFree.getAttribute('aria-label');
    await firstFree.click();

    const createDialog = page.getByRole('dialog');
    await expect(createDialog).toBeVisible();
    await createDialog.getByLabel('Title').fill(title);
    await createDialog.getByRole('button', { name: 'Create booking' }).click();
    await expect(createDialog).toHaveCount(0);

    const card = page.locator('.booking-card', { hasText: title });
    await expect(card).toBeVisible();

    // Anything the browser navigates away from loses this flag: it is the check that the
    // cancellation lands by router.refresh() and not by a page load (§2.2).
    await page.evaluate(() => {
      (window as Window & { __stayedOnPage?: boolean }).__stayedOnPage = true;
    });

    await card.click();

    const cancelDialog = page.getByRole('dialog');
    await expect(cancelDialog).toBeVisible();
    await expect(cancelDialog).toContainText(title);
    await expect(cancelDialog).toContainText('Ithaca');

    await cancelDialog.getByRole('button', { name: 'Cancel booking' }).click();

    await expect(cancelDialog).toHaveCount(0);
    await expect(page.locator('.toast', { hasText: `Cancelled "${title}"` })).toBeVisible();
    await expect(page.locator('.booking-card', { hasText: title })).toHaveCount(0);
    // The freed cell is bookable again, under the same label it had before.
    await expect(page.locator(`button.schedule-slot[aria-label="${slotLabel}"]`)).toBeVisible();

    expect(
      await page.evaluate(
        () => (window as Window & { __stayedOnPage?: boolean }).__stayedOnPage === true,
      ),
    ).toBe(true);

    // And it is really gone, not only removed from the DOM: a fresh load agrees.
    await page.reload();
    await expect(page.locator('.booking-card', { hasText: title })).toHaveCount(0);

    expect(consoleProblems).toEqual([]);
  });
});
