import { test, expect } from '@playwright/test';

test('register, reload, sign out, and sign back in with a synthetic user', async ({ page }) => {
  const email = `synthetic-${Date.now()}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic User');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByText('Welcome to your workspace.')).toBeVisible();
  await page.reload();
  await expect(page.locator('.user-menu summary')).toBeVisible();
  await page.locator('.user-menu summary').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.locator('.user-menu summary').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
});
