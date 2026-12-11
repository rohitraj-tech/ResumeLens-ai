import { expect, test } from '@playwright/test';

test('real authentication feedback, session restoration and protected redirect', async ({
  page,
  context
}) => {
  const email = `auth-ui-${Date.now()}@example.test`;
  const password = 'synthetic-password-123';
  await page.goto('/app/skills?view=example');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('link', { name: /Create an account/ }).click();
  await page.getByLabel('Name', { exact: true }).fill('Synthetic User');
  await page.getByLabel('Email address').fill(email);
  const passwordInput = page.getByLabel('Password', { exact: true });
  await passwordInput.fill(password);
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(passwordInput).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await expect(passwordInput).toHaveAttribute('type', 'password');
  let registrationRequests = 0;
  await page.route('**/api/v1/auth/register', async (route) => {
    registrationRequests += 1;
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fulfill({ response });
  });
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('button', { name: /Please wait/ })).toBeDisabled();
  await page.locator('form').evaluate((form) => form.requestSubmit());
  await expect(page).toHaveURL(/\/app\/skills\?view=example$/);
  expect(registrationRequests).toBe(1);
  await page.unroute('**/api/v1/auth/register');
  await page.reload();
  await expect(page.locator('.user-menu summary')).toBeVisible();
  await page.locator('.user-menu summary').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('incorrect-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid email or password');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/skills\?view=example$/);
  await page.locator('.user-menu summary').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('link', { name: /Create an account/ }).click();
  await page.getByLabel('Name', { exact: true }).fill('Synthetic User');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert')).toContainText('already exists');
  await context.addCookies([
    {
      name: 'resumelens_session',
      value: 'invalid-expired-session',
      url: new URL(page.url()).origin,
      httpOnly: true,
      sameSite: 'Strict'
    }
  ]);
  await page.goto('/app/skills');
  await expect(page).toHaveURL(/\/login$/);
});

for (const width of [320, 390, 1280]) {
  test(`authentication layout and controls at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/register');
    await expect(page.getByRole('heading', { name: 'Create your account.' })).toBeVisible();
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true
    );
    await page.screenshot({ path: testInfo.outputPath('auth-light.png'), fullPage: true });
    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await page.screenshot({ path: testInfo.outputPath('auth-dark.png'), fullPage: true });
    await page.getByRole('link', { name: 'Sign in', exact: false }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
    expect(errors).toEqual([]);
  });
}
