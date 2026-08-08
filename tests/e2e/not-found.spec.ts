import { expect, test } from '@playwright/test';

// An address that matches nothing is the one screen a reader can reach without a route, and
// the framework ships its own for it: black on white, English whatever the locale says, and
// no link anywhere. That page passes every other check in this suite precisely because no
// other check ever looks at it — hence this one.

test('an address that matches nothing answers 404 in this product, not the framework', async ({
  page,
}) => {
  const consoleProblems: string[] = [];
  page.on('console', (message) => {
    // Chromium notes the document's own status in the console, and here that status is 404
    // on purpose — a page that says "not found" with a 200 would be the actual defect. The
    // note is the browser's, not this product's, so it is not one of the warnings the rest
    // of this suite refuses to ship.
    const browsersOwnNoteAboutTheStatus = message.text().includes('status of 404');
    if (
      (message.type() === 'warning' || message.type() === 'error') &&
      !browsersOwnNoteAboutTheStatus
    ) {
      consoleProblems.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => consoleProblems.push(`pageerror: ${error.message}`));

  const response = await page.goto('/no-such-page');
  expect(response?.status(), 'the status the browser was given').toBe(404);

  // The framework's own page has neither of these, so either one alone would catch its return.
  await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
  const back = page.getByRole('link', { name: 'Go to the schedule' });
  await expect(back).toBeVisible();

  // No session, so the way out is the login screen — the point being that it is a way out.
  await back.click();
  await expect(page).toHaveURL(/\/login/);

  expect(consoleProblems).toEqual([]);
});

test('it speaks the reader’s language, and does not scroll sideways at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/no-such-page');

  await page.getByRole('button', { name: 'Українська' }).click();
  await expect(page.getByRole('heading', { name: 'Такої сторінки немає' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'До розкладу' })).toBeVisible();

  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth === document.documentElement.clientWidth,
  );
  expect(fits, 'the document fits 390px').toBe(true);
});
