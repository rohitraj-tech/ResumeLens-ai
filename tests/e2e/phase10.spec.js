import { test, expect } from '@playwright/test';

test('history, downloads and account settings use owner-scoped persisted data', async ({
  browser
}) => {
  test.setTimeout(90000);
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const origin = 'http://127.0.0.1:5173';
  const headers = { Origin: origin, 'X-CSRF-Protection': '1' };
  const email = `phase10-${Date.now()}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic User');
  await page.getByLabel('Email address').fill(email);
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
          title: 'Platform Engineer',
          company: 'Example Company',
          description: 'Required React and Python',
          preferredSkills: []
        }
      })
    ).json()
  ).job;
  const response = await context.request.post(`${origin}/api/v1/analyses`, {
    headers,
    data: { resumeId: resume._id, jobId: job._id }
  });
  expect(response.status()).toBe(201);
  const analysis = (await response.json()).analysis;
  for (const format of ['pdf', 'csv', 'json']) {
    const download = await context.request.get(
      `${origin}/api/v1/analyses/${analysis._id}/report/${format}`
    );
    expect(download.status()).toBe(200);
    expect(download.headers()['content-disposition']).toContain('attachment');
    const data = await download.body();
    if (format === 'pdf') expect(data.subarray(0, 5).toString()).toBe('%PDF-');
    if (format === 'csv') expect(data.toString()).toContain('React');
    if (format === 'json') expect(JSON.parse(data.toString()).analysis._id).toBe(analysis._id);
  }
  const foreign = await browser.newContext();
  await foreign.request.post(`${origin}/api/v1/auth/register`, {
    headers,
    data: {
      name: 'Other User',
      email: `phase10-other-${Date.now()}@example.test`,
      password: 'synthetic-password-123'
    }
  });
  expect(
    (await foreign.request.get(`${origin}/api/v1/analyses/${analysis._id}/report/pdf`)).status()
  ).toBe(404);
  await page.getByRole('link', { name: 'History & reports' }).click();
  await page.getByLabel('Company or job title').fill('platform');
  await expect(page.getByRole('heading', { name: /Platform Engineer/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: /Platform Engineer/ })).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: 'PDF', exact: true }).click();
  expect((await downloadPromise).suggestedFilename()).toMatch(/\.pdf$/);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  const previousSession = await browser.newContext();
  expect(
    (
      await previousSession.request.post(`${origin}/api/v1/auth/login`, {
        headers,
        data: { email, password: 'synthetic-password-123' }
      })
    ).status()
  ).toBe(200);
  await page.getByLabel('Name', { exact: true }).fill('Updated Synthetic');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile updated.')).toBeVisible();
  await page.getByLabel('Current password').fill('synthetic-password-123');
  await page.getByLabel('New password').fill('synthetic-password-456');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed; other sessions were revoked.')).toBeVisible();
  expect((await previousSession.request.get(`${origin}/api/v1/auth/session`)).status()).toBe(401);
  await page.getByRole('button', { name: 'Sign out other sessions' }).click();
  await expect(page.getByText('Other sessions revoked.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Updated Synthetic');
  await foreign.close();
  await previousSession.close();
  await context.close();
});
