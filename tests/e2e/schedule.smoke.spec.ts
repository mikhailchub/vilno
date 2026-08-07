import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const DEMO_EMAIL = 'odysseus@vilno.test';
const DEMO_PASSWORD = 'wine-dark-sea-2026';

async function signIn(context: BrowserContext, page: Page): Promise<void> {
  await page.goto('/login');
  await context.addCookies([{ name: 'tz', value: 'Asia/Tokyo', url: new URL(page.url()).origin }]);
  await page.getByLabel('Email').fill(DEMO_EMAIL);
  await page.getByLabel('Password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/rooms\/[0-9a-f-]+/);
  await expect(page.getByRole('heading', { name: 'Ithaca' })).toBeVisible();
  await expect(page.locator('[data-timezone-state="resolved"]')).toBeVisible();
}

async function clearTimeZoneCookie(context: BrowserContext): Promise<void> {
  await context.clearCookies({ name: 'tz' });
}

async function expectCollapsedOnFirstPaint(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as Window & { __roomRailFirstWidth?: number }).__roomRailFirstWidth ?? null,
      ),
    )
    .toBe(56);
}

test.describe('weekly schedule', () => {
  test.use({ timezoneId: 'Asia/Tokyo' });

  test('renders the server grid, room rail, and week navigation across timezones', async ({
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
    const roomPath = new URL(page.url()).pathname;
    await clearTimeZoneCookie(context);

    const response = await page.goto(`${roomPath}?tz=Asia%2FTokyo`);
    expect(response).not.toBeNull();
    const serverHtml = await response!.text();
    expect(serverHtml).toContain('data-timezone-state="resolved"');
    expect(serverHtml).toContain('Asia/Tokyo');
    expect(serverHtml).not.toContain('data-timezone-state="bootstrap"');
    expect(serverHtml).not.toContain('room-rail--loading');
    expect(serverHtml).not.toContain('schedule-heading--loading');

    await expect(page.locator('[data-timezone-state="resolved"]')).toContainText(
      'Asia/Tokyo (UTC+9)',
    );
    await expect(page.locator('.time-label').first()).toHaveText('13:00');
    await expect(page.locator('.time-label').nth(1)).toHaveText('14:00');
    await expect(page.locator('.time-label')).toHaveCount(14);
    await expect(page.locator('.schedule-slot')).toHaveCount(196);
    // Four rows at each end are drawn and closed: the office day has hours around it to be
    // an edge against (D25).
    await expect(
      page.locator('.schedule-day').first().locator('.schedule-slot--closed'),
    ).toHaveCount(8);
    await expect(page.locator('.day-head')).toHaveCount(7);
    await expect(page.locator('.day-head').first().locator('strong')).toHaveText('Mon');
    await expect(page.locator('.day-head').first().locator('span')).toHaveText(/\d{2}\.\d{2}/);
    await expect(page.locator('.day-head--today')).toHaveCount(1);
    await expect(page.locator('.schedule-day--today')).toHaveCount(1);
    await expect(
      page.locator('.booking-card', { hasText: 'Council before departure' }),
    ).toContainText('Odysseus of Ithaca');

    // Band one carries the bell on every authenticated screen. It is a popover, so Escape
    // closes it and the focus goes back to the button that opened it — nothing is trapped
    // and nothing behind it is inert.
    const bell = page.getByRole('button', { name: /Notifications/ });
    await expect(bell).toHaveAttribute('aria-expanded', 'false');
    await bell.click();
    await expect(page.locator('.notifications__panel')).toBeVisible();
    await expect(bell).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('.notifications__panel')).toHaveCount(0);
    await expect(bell).toBeFocused();

    const cookieResponse = await page.goto(roomPath);
    expect(cookieResponse).not.toBeNull();
    const cookieServerHtml = await cookieResponse!.text();
    expect(cookieServerHtml).toContain('data-timezone-state="resolved"');
    expect(cookieServerHtml).toContain('Asia/Tokyo');
    expect(cookieServerHtml).not.toContain('data-timezone-state="bootstrap"');

    const compactBooking = page.locator('.booking-card', {
      hasText: 'Morning assembly on Scheria',
    });
    await page.getByRole('link', { name: /Scheria, floor 1/ }).click();
    await expect(page).toHaveURL(/\/rooms\/[0-9a-f-]+$/);
    await expect(compactBooking).toBeVisible();
    await expect(compactBooking.locator('.booking-card__meta')).toHaveCount(0);
    // What a one-slot card owes the reader is a full accessible name, since it has no room
    // for the meta line above. Which name depends on the clock and not on this test: the
    // seed puts this booking at 09:00 of the office day it ran on, and it belongs to the
    // demo user, so a gate that runs before 09:30 in Kyiv finds it still cancellable and the
    // card is a button reading "your booking". Both spellings are correct; pinning one of
    // them made the suite red for the nine hours a day the other one is right.
    await expect(compactBooking).toHaveAttribute(
      'aria-label',
      /^Morning assembly on Scheria, (?:booked by Odysseus of Ithaca|your booking), \d{2}:\d{2} to \d{2}:\d{2}/,
    );

    await page.getByRole('link', { name: 'Next week' }).click();
    await expect(page).toHaveURL(/week=\d{4}-W\d{2}/, { timeout: 10_000 });
    await expect(page.locator('.week-navigation__label')).toHaveText(
      /W\d{2} · \d{1,2}(?: [A-Z][a-z]{2})?–\d{1,2} [A-Z][a-z]{2} \d{4}/,
    );

    await page.goto(`${new URL(page.url()).pathname}?tz=Asia%2FTokyo&week=2030-W01`);
    await expect(page.getByText('New booking', { exact: true })).toBeVisible();
    await expect(page.getByText('View available slots', { exact: true })).toHaveCount(0);
    await page.getByRole('link', { name: 'This week' }).click();
    await expect(page).not.toHaveURL(/week=/);

    await page.getByRole('button', { name: 'Collapse rooms' }).click();
    await expect(page.locator('.room-rail')).toHaveClass(/room-rail--collapsed/);

    await page.addInitScript(() => {
      const measuredWindow = window as Window & { __roomRailFirstWidth?: number };
      measuredWindow.__roomRailFirstWidth = undefined;
      const capture = () => {
        const rail = document.querySelector<HTMLElement>('.room-rail');
        if (rail === null) return;
        measuredWindow.__roomRailFirstWidth = rail.getBoundingClientRect().width;
        observer.disconnect();
      };
      const observer = new MutationObserver(capture);
      observer.observe(document, { childList: true, subtree: true });
      capture();
    });

    await page.reload();
    await expectCollapsedOnFirstPaint(page);
    await expect(page.locator('.room-rail')).toHaveClass(/room-rail--collapsed/);

    await page.getByRole('link', { name: 'Next week' }).click();
    await expectCollapsedOnFirstPaint(page);
    await expect(page.locator('.room-rail')).toHaveClass(/room-rail--collapsed/);
    await page.getByRole('link', { name: 'Previous week' }).click();
    await expectCollapsedOnFirstPaint(page);
    await expect(page.locator('.room-rail')).toHaveClass(/room-rail--collapsed/);
    await page.getByRole('link', { name: 'This week' }).click();
    await expectCollapsedOnFirstPaint(page);
    await expect(page.locator('.room-rail')).toHaveClass(/room-rail--collapsed/);

    await page.getByRole('link', { name: /Ithaca, floor 1/ }).click();
    await expect(page.locator('.room-rail')).toHaveClass(/room-rail--collapsed/);
    await page.getByRole('button', { name: 'Expand rooms' }).click();
    await page.getByRole('combobox', { name: 'Seats', exact: true }).selectOption('8');
    await expect(page).toHaveURL(/minCapacity=8/);
    await expect(page.getByRole('button', { name: 'Collapse rooms' })).toBeDisabled();

    expect(consoleProblems).toEqual([]);
  });

  test('bootstraps an unknown browser timezone through one skeleton transition', async ({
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
    const roomPath = new URL(page.url()).pathname;
    await clearTimeZoneCookie(context);

    let rscRefreshes = 0;
    page.on('request', (request) => {
      if (request.url().includes(roomPath) && request.headers().rsc === '1') {
        rscRefreshes += 1;
      }
    });

    const response = await context.request.get(roomPath);
    expect(response.ok()).toBe(true);
    const serverHtml = await response.text();
    expect(serverHtml).toContain('data-timezone-state="bootstrap"');
    expect(serverHtml).not.toContain('data-timezone-state="resolved"');

    await page.goto(roomPath);
    await expect.poll(() => rscRefreshes).toBe(1);
    await expect(page.locator('[data-timezone-state="resolved"]')).toContainText('Asia/Tokyo', {
      timeout: 10_000,
    });
    await expect(page.locator('.time-label').first()).toHaveText('13:00');
    await expect(page.locator('.time-label')).toHaveCount(14);
    expect(consoleProblems).toEqual([]);
  });
});
