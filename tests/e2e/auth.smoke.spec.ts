import { expect, test } from '@playwright/test';

test('registration creates a session that survives reload', async ({ page }) => {
  const email = `e2e-${crypto.randomUUID()}@example.com`;

  await page.goto('/register');
  await page.getByLabel('Name').fill('E2E Reviewer');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('correct-horse-battery-staple');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Welcome, E2E Reviewer' })).toBeVisible();

  await page.reload();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Session active')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Welcome, E2E Reviewer' })).toBeVisible();
});
