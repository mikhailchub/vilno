import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const DEMO_EMAIL = 'odysseus@vilno.test';
const DEMO_PASSWORD = 'wine-dark-sea-2026';
const USER_TZ = 'Europe/Berlin';

async function signIn(context: BrowserContext, page: Page): Promise<string> {
  await page.goto('/login');
  await context.addCookies([{ name: 'tz', value: USER_TZ, url: new URL(page.url()).origin }]);
  await page.getByLabel('Email').fill(DEMO_EMAIL);
  await page.getByLabel('Password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/rooms\/[0-9a-f-]+/);
  return new URL(page.url()).pathname;
}

async function documentFitsViewport(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth === document.documentElement.clientWidth,
  );
}

test.describe('390px viewport', () => {
  test.use({ viewport: { width: 390, height: 844 }, timezoneId: USER_TZ });

  test('the schedule stays usable without page-level horizontal overflow (§9.3)', async ({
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

    await signIn(context, page);
    await expect(page.locator('[data-timezone-state="resolved"]')).toBeVisible();

    // §9.3's own check: the document itself never scrolls sideways, even though the grid
    // underneath — 7 columns wide — is far wider than 390px on its own.
    expect(await documentFitsViewport(page)).toBe(true);

    // A first-ever visit on a narrow screen starts with the room rail collapsed to its icon
    // strip: there is no width to spare for a 250px list of room names next to the grid.
    await expect(page.locator('.room-rail')).toHaveClass(/room-rail--collapsed/);

    // Own vs. someone else's booking is a fill the reader tells apart without a click.
    const ownBooking = page.locator('.booking-card', { hasText: 'Council before departure' });
    const otherBooking = page.locator('.booking-card', { hasText: 'The loom after council' });
    await expect(ownBooking).toHaveClass(/booking-card--own/);
    await expect(otherBooking).not.toHaveClass(/booking-card--own/);

    // Week view (the default): every day is present in the DOM for the sticky-time-column
    // horizontal scroll, even though only one screenful is visible at a time.
    await expect(page.locator('.day-head')).toHaveCount(7);
    const shell = page.locator('.schedule-grid-shell');
    await expect(shell).toHaveAttribute('data-view', 'week');

    // The day-view switch: hides six of the seven columns via CSS rather than re-rendering,
    // so the grid fits the viewport with no horizontal scroll left to do.
    await page.getByRole('button', { name: 'Day view' }).click();
    await expect(shell).toHaveAttribute('data-view', 'day');
    await expect(page.locator('.day-head:visible')).toHaveCount(1);
    await expect(page.locator('.schedule-day:visible')).toHaveCount(1);
    expect(await documentFitsViewport(page)).toBe(true);

    const activeDayBefore = await shell.getAttribute('data-active-day');
    await page.getByRole('button', { name: 'Next day' }).click();
    await expect(shell).not.toHaveAttribute('data-active-day', activeDayBefore ?? '');
    await expect(page.locator('.day-head:visible')).toHaveCount(1);

    await page.getByRole('button', { name: 'Previous day' }).click();
    await expect(shell).toHaveAttribute('data-active-day', activeDayBefore ?? '');

    // Back to week view leaves the grid exactly as it was: still no page-level overflow.
    await page.getByRole('button', { name: 'Week view' }).click();
    await expect(shell).toHaveAttribute('data-view', 'week');
    await expect(page.locator('.day-head')).toHaveCount(7);
    expect(await documentFitsViewport(page)).toBe(true);

    expect(consoleProblems).toEqual([]);
  });
});
