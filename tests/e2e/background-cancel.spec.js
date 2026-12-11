import { test, expect } from '@playwright/test';

// Run with the disposable queue available and no worker, so cancellation is deterministic.
test('cancels a queued job and retries it', async ({ page, context }) => {
  const origin = new URL(test.info().project.use.baseURL).origin;
  const headers = { Origin: origin, 'X-CSRF-Protection': '1' };
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Cancel');
  await page.getByLabel('Email address').fill(`cancel-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app$/);
  const resume = await context.request.post(`${origin}/api/v1/resumes`, {
    headers,
    data: { name: 'Cancel synthetic', text: 'SKILLS\nReact' }
  });
  const job = await context.request.post(`${origin}/api/v1/jobs`, {
    headers,
    data: {
      title: 'Engineer',
      company: 'Example',
      description: 'Required React',
      preferredSkills: []
    }
  });
  expect(resume.status()).toBe(201);
  expect(job.status()).toBe(201);
  await page.getByRole('link', { name: 'Analysis', exact: true }).click();
  await page.getByLabel('Saved resume').selectOption({ label: 'Cancel synthetic' });
  await page.getByLabel('Saved job description').selectOption({ label: 'Engineer · Example' });
  await page.getByRole('button', { name: 'Run in background' }).click();
  await expect(page).toHaveURL(/\?job=/);
  const initial = page.url();
  await page.getByRole('button', { name: 'Cancel queued job' }).click();
  await expect(page.getByText('Background job: cancelled')).toBeVisible();
  await page.getByRole('button', { name: 'Retry background analysis' }).click();
  await expect(page).not.toHaveURL(initial);
  await expect(page.getByText('Background job: initializing')).toBeVisible();
});
