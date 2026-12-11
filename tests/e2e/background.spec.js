import { test, expect } from '@playwright/test';

test('tracks an accepted background analysis across refresh', async ({ browser }) => {
  test.setTimeout(60000);
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/register');
  const origin = new URL(page.url()).origin;
  const headers = { Origin: origin, 'X-CSRF-Protection': '1' };
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Background');
  await page.getByLabel('Email address').fill(`background-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app$/);
  const resume = await context.request.post(`${origin}/api/v1/resumes`, {
    headers,
    data: { name: 'Background synthetic', text: 'SKILLS\nReact' }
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
  await page.getByLabel('Saved resume').selectOption({ label: 'Background synthetic' });
  await page.getByLabel('Saved job description').selectOption({ label: 'Engineer · Example' });
  await page.getByRole('button', { name: 'Run in background' }).click();
  await expect(page).toHaveURL(/\/app\/analysis\?job=/);
  await page.reload();
  await expect(page).toHaveURL(/\/app\/analysis\?id=/, { timeout: 30000 });
  await expect(page.getByRole('heading', { name: 'Evidence and requirements' })).toBeVisible();
  await context.close();
});
