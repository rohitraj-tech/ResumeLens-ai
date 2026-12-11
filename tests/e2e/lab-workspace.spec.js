import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('lab measures mock experiments, imports local summaries and clears the user cache', async ({
  page
}) => {
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Lab');
  await page.getByLabel('Email address').fill(`lab-ui-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.getByRole('link', { name: 'AI Engineering Lab' }).click();
  await expect(
    page.getByText('Live provider benchmarks are not available in this application.')
  ).toBeVisible();
  await page.getByLabel('Samples per configuration').fill('5');
  await page.getByRole('button', { name: 'Run benchmark' }).click();
  await expect(page.getByRole('heading', { name: 'Mock benchmark results' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Synthetic mock evaluation' })).toBeVisible();
  await expect(page.getByText('External AI API calls: 0', { exact: false })).toBeVisible();
  await expect(page.getByRole('meter', { name: 'sequential cold median latency' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cache inspector' })).toBeVisible();
  await expect(page.getByText('100.0%').first()).toBeVisible();
  const csvDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const download = await csvDownload;
  expect(download.suggestedFilename()).toBe('resumelens-synthetic-benchmark.csv');
  expect(await readFile(await download.path(), 'utf8')).toContain('"strategy","cacheMode"');
  await page.getByRole('button', { name: 'Refresh synthetic measurements' }).click();
  await expect(page.getByRole('heading', { name: 'Mock benchmark results' })).toBeVisible();
  await page.getByLabel('Import k6 summary').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{bad')
  });
  await expect(page.getByRole('alert')).toContainText('Could not read supported k6 summary');
  await page.getByLabel('Import k6 summary').setInputFiles({
    name: 'synthetic-summary.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        metrics: { http_reqs: { count: 100, rate: 5 }, http_req_duration: { 'p(95)': 88 } }
      })
    )
  });
  await expect(page.getByText('Imported file: synthetic-summary.json')).toBeVisible();
  await expect(page.getByText('88 ms', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Remove imported summary' }).click();
  await expect(page.getByText('Imported file: synthetic-summary.json')).toHaveCount(0);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Clear suggestion cache' }).click();
  await expect(page.getByText('Suggestion cache cleared for future requests.')).toBeVisible();
  await page.getByRole('button', { name: 'Refresh health' }).click();
  await expect(page.getByText('One browser-to-API sample, not p95')).toBeVisible();
  await page.screenshot({ path: 'client/test-results/lab-workspace-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true
  );
  await page.screenshot({ path: 'client/test-results/lab-workspace-mobile.png', fullPage: true });
  await page.route('**/api/v1/lab/benchmark', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue().catch(() => {});
  });
  await page.getByRole('button', { name: 'Run benchmark' }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByText('Benchmark cancelled.')).toBeVisible();
  expect(errors).toEqual([]);
});
