import { test, expect } from '@playwright/test';

test('synthetic lab measures, exports and isolates execution timelines', async ({ browser }) => {
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const origin = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173';
  const headers = { Origin: origin, 'X-CSRF-Protection': '1' };
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Lab Test');
  await page.getByLabel('Email address').fill(`lab-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app$/);
  const resume = (
    await (
      await context.request.post(`${origin}/api/v1/resumes`, {
        headers,
        data: { name: 'Synthetic', text: 'SKILLS\nReact' }
      })
    ).json()
  ).resume;
  const job = (
    await (
      await context.request.post(`${origin}/api/v1/jobs`, {
        headers,
        data: {
          title: 'Engineer',
          company: 'Example',
          description: 'Required React',
          preferredSkills: []
        }
      })
    ).json()
  ).job;
  expect(
    (
      await context.request.post(`${origin}/api/v1/analyses`, {
        headers,
        data: { resumeId: resume._id, jobId: job._id }
      })
    ).status()
  ).toBe(201);
  const own = await (await context.request.get(`${origin}/api/v1/lab/executions`)).json();
  expect(own.executions).toHaveLength(1);
  expect(own.executions[0].events.map((event) => event.stage)).toContain('score_calculation');
  expect(JSON.stringify(own)).not.toContain('SKILLS');
  const foreign = await browser.newContext();
  await foreign.request.post(`${origin}/api/v1/auth/register`, {
    headers,
    data: {
      name: 'Other Test',
      email: `lab-other-${Date.now()}@example.test`,
      password: 'synthetic-password-123'
    }
  });
  expect(
    (await (await foreign.request.get(`${origin}/api/v1/lab/executions`)).json()).executions
  ).toEqual([]);
  await page.getByRole('link', { name: 'AI Engineering Lab' }).click();
  await page.locator('.lab-traces summary').first().click();
  await expect(page.getByText('Score calculation')).toBeVisible();
  await expect(page.getByText('Analysis cache lookup')).toBeVisible();
  await expect(page.getByText('Not recorded').first()).toBeVisible();
  await page.getByLabel('Samples per configuration').fill('5');
  await page.getByRole('button', { name: 'Run benchmark' }).click();
  await expect(page.getByRole('heading', { name: 'Mock benchmark results' })).toBeVisible();
  await expect(page.getByText('Not enough samples').first()).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON' }).click();
  expect((await downloadPromise).suggestedFilename()).toBe('resumelens-synthetic-benchmark.json');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { name: 'Mock benchmark results' })).toBeVisible();
  await foreign.close();
  await context.close();
});
