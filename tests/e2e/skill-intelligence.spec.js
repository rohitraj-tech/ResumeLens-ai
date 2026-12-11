import { expect, test } from '@playwright/test';

test('skill matrix filters, verified evidence and learning progress persist', async ({ page }) => {
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Skills');
  await page.getByLabel('Email address').fill(`skills-ui-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app$/);
  const headers = { Origin: new URL(page.url()).origin, 'X-CSRF-Protection': '1' };
  const create = async (path, data) => {
    const response = await page.request.post(`/api/v1${path}`, { headers, data });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const resume = (
    await create('/resumes', { name: 'Synthetic skills resume', text: 'SKILLS\nJavaScript' })
  ).resume;
  const job = (
    await create('/jobs', {
      title: 'Engineer',
      company: 'Example',
      description: 'Required JavaScript and Python.\nPreferred React.',
      preferredSkills: []
    })
  ).job;
  const analysis = (
    await create('/analyses', { resumeId: resume._id, jobId: job._id, consent: false })
  ).analysis;
  await page
    .getByRole('complementary', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Skill Intelligence' })
    .click();
  await expect(page.getByText('Choose an analysis to begin.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Analysis', exact: true }).selectOption(analysis._id);
  await expect(page).toHaveURL(new RegExp(`id=${analysis._id}`));
  await expect(page.getByText('Mock simulation — not live AI.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Skills matrix' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Filter' }).selectOption('direct');
  await expect(page.getByRole('row').filter({ hasText: 'JavaScript' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Python' })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Filter' }).selectOption('related');
  await expect(page.getByText('No skills match these filters.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Filter' }).selectOption('preferred');
  await expect(page.getByRole('row').filter({ hasText: 'React' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Filter' }).selectOption('missing');
  await page.getByRole('textbox', { name: 'Search skills' }).fill('Python');
  const python = page.getByRole('row').filter({ hasText: 'Python' });
  await python.getByText('View evidence').click();
  await expect(python.getByText('No supporting evidence found.')).toBeVisible();
  await expect(python.getByText(/Verified quotations confirm text presence/)).toBeVisible();
  await python.getByLabel('Learning task completed').check();
  await expect(page.getByText('1 / 2 completed')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Analysis', exact: true })).toHaveValue(
    analysis._id
  );
  await expect(
    page.getByRole('row').filter({ hasText: 'Python' }).getByLabel('Learning task completed')
  ).toBeChecked();
  await expect(
    page.getByText(/Completed learning tasks do not become verified experience/)
  ).toBeVisible();
  await page.getByRole('row').filter({ hasText: 'JavaScript' }).getByText('View evidence').click();
  await expect(
    page
      .getByRole('row')
      .filter({ hasText: 'JavaScript' })
      .getByText(/Resume:.*JavaScript/)
  ).toBeVisible();
  await page.screenshot({
    path: 'client/test-results/skill-intelligence-desktop.png',
    fullPage: true
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true
  );
  await page.screenshot({
    path: 'client/test-results/skill-intelligence-mobile.png',
    fullPage: true
  });
  await page.getByRole('link', { name: 'Open analysis →', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/app/analysis\\?id=${analysis._id}`));
  expect(errors).toEqual([]);
});
