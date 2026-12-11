import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  test(`theme foundation persists and fits ${width}px viewport`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const root = page.locator('html');
    await expect(root).toHaveAttribute('data-theme', 'dark');
    expect(
      await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--primary').trim()
      )
    ).toBe('#24cfa6');
    expect(
      await page
        .locator('h1')
        .first()
        .evaluate((element) => getComputedStyle(element).fontFamily)
    ).toContain('Space Grotesk');
    await page.screenshot({
      path: testInfo.outputPath('dark-theme.png'),
      fullPage: true,
      animations: 'disabled'
    });
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await expect(root).toHaveAttribute('data-theme', 'light');
    await page.reload();
    await expect(root).toHaveAttribute('data-theme', 'light');
    await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true
    );
    const duration = await page.evaluate(() => {
      const skeleton = document.createElement('div');
      skeleton.className = 'skeleton';
      document.body.append(skeleton);
      const value = getComputedStyle(skeleton).animationDuration;
      skeleton.remove();
      return value;
    });
    expect(parseFloat(duration)).toBeLessThan(0.001);
    await page.screenshot({
      path: testInfo.outputPath('theme.png'),
      fullPage: true,
      animations: 'disabled'
    });
  });
}
