import { expect, test } from '@playwright/test';

for (const width of [320, 390, 768, 1280]) {
  test(`navbar and fictional hero preview work at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Your resume deserves more than a score.' })
    ).toBeVisible();
    await expect(page.getByText('FICTIONAL PREVIEW')).toBeVisible();
    await expect(page.getByRole('link', { name: /Analyze Resume/ })).toHaveAttribute(
      'href',
      '/app/prepare'
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true
    );
    expect(
      await page
        .locator('header.marketing-header')
        .evaluate((element) => getComputedStyle(element).position)
    ).toBe('sticky');
    await page.screenshot({
      path: testInfo.outputPath('hero.png'),
      fullPage: false,
      animations: 'disabled'
    });
    if (width <= 950) {
      const toggle = page.getByRole('button', { name: /^(Open|Close) menu$/ });
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(
        page
          .getByRole('navigation', { name: 'Mobile navigation' })
          .getByRole('link', { name: 'Engineering' })
      ).toHaveAttribute('href', '/app/lab');
      await page.keyboard.press('Escape');
      await expect(toggle).toBeFocused();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    } else {
      await expect(page.locator('.marketing-menu-toggle')).toBeHidden();
      await expect(
        page
          .getByRole('navigation', { name: 'Main navigation' })
          .getByRole('link', { name: 'Engineering' })
      ).toHaveAttribute('href', '/app/lab');
    }
    await page.getByRole('link', { name: /Explore Demo/ }).click();
    await expect(page).toHaveURL(/#demo-preview$/);
    const evidence = page.getByRole('tab', { name: 'Evidence' });
    await evidence.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Suggestions' })).toBeFocused();
    await expect(page.getByText('Illustrative suggestion · not an AI result')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
