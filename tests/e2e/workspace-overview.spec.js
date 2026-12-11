import { expect, test } from '@playwright/test';

test('workspace uses saved analysis data and responsive navigation', async ({ page }) => {
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Dashboard User');
  await page.getByLabel('Email address').fill(`dashboard-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Your analysis journey starts here.')).toBeVisible();
  const headers = { Origin: 'http://127.0.0.1:5173', 'X-CSRF-Protection': '1' };
  const resumeResponse = await page.request.post('/api/v1/resumes', {
    headers,
    data: {
      name: 'Synthetic resume',
      text: 'EXPERIENCE\nBuilt synthetic test software with JavaScript.'
    }
  });
  expect(resumeResponse.status()).toBe(201);
  const resume = (await resumeResponse.json()).resume;
  const jobResponse = await page.request.post('/api/v1/jobs', {
    headers,
    data: {
      title: 'Test Engineer',
      company: 'Example Company',
      description: 'Required JavaScript and Python for synthetic systems.',
      preferredSkills: []
    }
  });
  expect(jobResponse.status()).toBe(201);
  const job = (await jobResponse.json()).job;
  const analysisResponse = await page.request.post('/api/v1/analyses', {
    headers,
    data: { resumeId: resume._id, jobId: job._id, consent: false }
  });
  expect(analysisResponse.status()).toBe(201);
  const analysis = (await analysisResponse.json()).analysis;
  await page.reload();
  await expect(page.getByText('Good to see you, Synthetic Dashboard User.')).toBeVisible();
  await expect(page.getByText('MOCK SIMULATION · NOT LIVE AI')).toBeVisible();
  await expect(page.locator('.dashboard-metric').first()).toContainText(
    `${analysis.scoring.total}%`
  );
  await expect(page.getByRole('heading', { name: 'Skill intelligence' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Evidence feed' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Saved version activity:/ })).toBeVisible();
  await expect(page.locator('.dashboard-recent')).toContainText('Test Engineer');
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await page.locator('.user-menu summary').click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await page.locator('.user-menu summary').click();
  await page.screenshot({ path: 'client/test-results/workspace-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true
  );
  await page.screenshot({ path: 'client/test-results/workspace-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByRole('complementary', { name: 'Workspace navigation' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open navigation' })).toHaveAttribute(
    'aria-expanded',
    'false'
  );
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page
    .getByRole('complementary', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Resume versions' })
    .click();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText(
    'Resume versions'
  );
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page
    .getByRole('complementary', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Overview' })
    .click();
  await expect(page.getByRole('heading', { name: 'Recent analyses' })).toBeVisible();
  expect(errors).toEqual([]);
});
