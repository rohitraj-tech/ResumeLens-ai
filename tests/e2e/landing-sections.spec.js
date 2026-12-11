import { expect, test } from '@playwright/test';

for (const width of [320, 390, 768, 1280]) {
  test(`landing sections render and work at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /More context.*Less guesswork/ })).toBeVisible();
    for (const title of [
      'Upload resume',
      'Enter job description',
      'AI analysis',
      'Verify evidence',
      'Improve with care'
    ])
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    for (const [name, href] of [
      ['Open analysis', '/app/analysis'],
      ['Explore evidence', '/app/analysis'],
      ['Open skill intelligence', '/app/skills'],
      ['Open improvement studio', '/app/studio'],
      ['Open engineering lab', '/app/lab']
    ])
      await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
    const screenshot = page.getByRole('img', {
      name: 'Actual analysis dashboard showing a synthetic mock resume result'
    });
    await screenshot.scrollIntoViewIfNeeded();
    await expect(screenshot).toBeVisible();
    await expect
      .poll(() => screenshot.evaluate((img) => img.complete && img.naturalWidth > 0))
      .toBe(true);
    const question = page.getByText('Is resume analysis available now?', { exact: true });
    await question.focus();
    await page.keyboard.press('Enter');
    await expect(question.locator('..')).toHaveAttribute('open', '');
    await page.keyboard.press('Enter');
    await expect(question.locator('..')).not.toHaveAttribute('open', '');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true
    );
    await page.screenshot({
      path: testInfo.outputPath('landing-dark.png'),
      fullPage: true,
      animations: 'disabled'
    });
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true
    );
    await page.screenshot({
      path: testInfo.outputPath('landing-light.png'),
      fullPage: true,
      animations: 'disabled'
    });
    expect(errors).toEqual([]);
  });
}
