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

    // The bell keeps its place in band one at this width — five items in one row — and the
    // panel it opens belongs to the viewport rather than to the bell, 16px in from each
    // side. Both are checked here because both are ways the page could start scrolling
    // sideways, which is the one thing this spec exists to prevent.
    const bell = page.getByRole('button', { name: /Notifications/ });
    await expect(bell).toHaveAttribute('aria-expanded', 'false');
    await bell.click();
    await expect(page.locator('.notifications__panel')).toBeVisible();
    expect(await documentFitsViewport(page)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('.notifications__panel')).toHaveCount(0);

    // Own vs. someone else's booking is a fill the reader tells apart without a click.
    const ownBooking = page.locator('.booking-card', { hasText: 'Council before departure' });
    const otherBooking = page.locator('.booking-card', { hasText: 'The loom after council' });
    await expect(ownBooking).toHaveClass(/booking-card--own/);
    await expect(otherBooking).not.toHaveClass(/booking-card--own/);

    // A phone opens on the day, not on the week (§9.3). Every column is still in the DOM —
    // the switch reveals one of seven that the server already rendered, rather than asking
    // for a different grid — and exactly one of them is on screen.
    const shell = page.locator('.schedule-grid-shell');
    await expect(shell).toHaveAttribute('data-view', 'day');
    await expect(page.locator('.day-head')).toHaveCount(7);
    await expect(page.locator('.day-head:visible')).toHaveCount(1);
    await expect(page.locator('.schedule-day:visible')).toHaveCount(1);
    expect(await documentFitsViewport(page)).toBe(true);

    // The stepper moves by one day, and one day is still all that is shown.
    const activeDayBefore = await shell.getAttribute('data-active-day');
    await page.getByRole('button', { name: 'Next day' }).click();
    await expect(shell).not.toHaveAttribute('data-active-day', activeDayBefore ?? '');
    await expect(page.locator('.day-head:visible')).toHaveCount(1);

    await page.getByRole('button', { name: 'Previous day' }).click();
    await expect(shell).toHaveAttribute('data-active-day', activeDayBefore ?? '');

    // Week is kept for a reader who would rather pan sideways: seven columns again, and the
    // page still does not scroll — the grid inside the card is what carries the overflow.
    await page.getByRole('button', { name: 'Week view' }).click();
    await expect(shell).toHaveAttribute('data-view', 'week');
    await expect(page.locator('.day-head:visible')).toHaveCount(7);
    expect(await documentFitsViewport(page)).toBe(true);

    // And back, because the switch is the reader's and not a one-way door.
    await page.getByRole('button', { name: 'Day view' }).click();
    await expect(shell).toHaveAttribute('data-view', 'day');
    await expect(page.locator('.day-head:visible')).toHaveCount(1);
    expect(await documentFitsViewport(page)).toBe(true);

    expect(consoleProblems).toEqual([]);
  });

  // Both defaults belong to the width, not to the page load: a window dragged across 640px
  // has to answer for itself, or a rail expanded on a laptop arrives on a phone still 250px
  // wide and the grid is a sliver again — the defect §9.3 asks about in the first place.
  test('the width decides the rail and the view, even without a reload (§9.3)', async ({
    context,
    page,
  }) => {
    await signIn(context, page);
    await expect(page.locator('[data-timezone-state="resolved"]')).toBeVisible();

    const rail = page.locator('.room-rail');
    const shell = page.locator('.schedule-grid-shell');
    await expect(rail).toHaveClass(/room-rail--collapsed/);
    await expect(shell).toHaveAttribute('data-view', 'day');

    // Wide: the rail is back where the stored preference puts it — expanded, nothing stored —
    // and the week comes back with it, since the switch does not exist at this width.
    await page.setViewportSize({ width: 1280, height: 844 });
    await expect(rail).not.toHaveClass(/room-rail--collapsed/);
    await expect(shell).toHaveAttribute('data-view', 'week');

    // Narrow again: neither the expanded rail nor the week is carried back across.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(rail).toHaveClass(/room-rail--collapsed/);
    await expect(shell).toHaveAttribute('data-view', 'day');
    expect(await documentFitsViewport(page)).toBe(true);
  });
});
