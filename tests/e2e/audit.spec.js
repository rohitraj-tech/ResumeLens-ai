import { test, expect } from '@playwright/test';

for (const viewport of [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 }
]) {
  test(`responsive navigation and keyboard interactions at ${viewport.width}px`, async ({
    page
  }, testInfo) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Your resume deserves more than a score.' })
    ).toBeVisible();
    const faq = page.locator('details').first();
    await faq.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(faq).toHaveAttribute('open', '');
    await faq.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(faq).not.toHaveAttribute('open', '');
    await page.goto('/register');
    await page.getByLabel('Name', { exact: true }).fill('Synthetic Audit');
    await page
      .getByLabel('Email address')
      .fill(`audit-${viewport.width}-${Date.now()}@example.test`);
    await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/app$/);
    if (viewport.width <= 800) {
      await page.getByRole('button', { name: 'Open navigation' }).click();
      const close = page
        .getByRole('complementary', { name: 'Workspace navigation' })
        .getByRole('button', { name: 'Close navigation' });
      await expect(close).toBeVisible();
      await close.click();
    }
    const theme = page.getByRole('button', { name: /Switch to (light|dark) theme/ });
    const before = await page.locator('html').getAttribute('data-theme');
    await theme.click();
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', before);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath('workspace.png'),
      fullPage: true,
      animations: 'disabled'
    });
    expect(errors).toEqual([]);
  });
}
