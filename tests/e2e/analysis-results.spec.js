import { expect, test } from '@playwright/test';

test('real saved mock analysis displays score, filters and verified evidence responsively', async ({
  page
}) => {
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Results');
  await page.getByLabel('Email address').fill(`results-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app$/);
  const headers = { Origin: new URL(page.url()).origin, 'X-CSRF-Protection': '1' };
  const resume = await page.request.post('/api/v1/resumes', {
    headers,
    data: {
      name: 'Synthetic resume',
      text: 'EXPERIENCE\nBuilt synthetic systems with JavaScript.\nSKILLS\nJavaScript'
    }
  });
  const job = await page.request.post('/api/v1/jobs', {
    headers,
    data: {
      title: 'Engineer',
      company: 'Example',
      description: 'Required JavaScript and Python.',
      preferredSkills: []
    }
  });
  expect(resume.status()).toBe(201);
  expect(job.status()).toBe(201);
  const response = await page.request.post('/api/v1/analyses', {
    headers,
    data: {
      resumeId: (await resume.json()).resume._id,
      jobId: (await job.json()).job._id,
      consent: false
    }
  });
  expect(response.status()).toBe(201);
  const analysis = (await response.json()).analysis;
  await page.goto(`/app/analysis?id=${analysis._id}`);
  await expect(
    page.getByRole('img', { name: `Estimated job-match score: ${analysis.scoring.total} percent` })
  ).toBeVisible();
  await expect(page.getByText(/effective.*contribution/).first()).toBeVisible();
  await page.screenshot({
    path: 'client/test-results/analysis-overview-desktop.png',
    fullPage: true
  });
  await page.getByText('Analysis limitations').click();
  await expect(page.getByText(/Matches are interpretations/)).toBeVisible();
  await page.getByRole('tab', { name: 'Skills' }).click();
  await page.getByLabel('Match status').selectOption('missing');
  await expect(page.getByRole('button', { name: /Python.*missing/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /JavaScript.*direct/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Python.*missing/ }).click();
  await expect(page.getByText('No supporting evidence found.')).toBeVisible();
  await page.getByRole('button', { name: 'JavaScript', exact: true }).click();
  await expect(page.locator('.evidence-selected')).toHaveText('JavaScript');
  await expect(
    page.locator('.evidence-detail').getByText('“JavaScript”', { exact: true })
  ).toBeVisible();
  await expect(page.locator('.evidence-detail blockquote')).toContainText('JavaScript');
  await page.getByLabel('Search resume').fill('systems');
  await expect(page.locator('.search-highlight')).toContainText('systems');
  await page
    .getByRole('navigation', { name: 'Resume sections' })
    .getByRole('button', { name: 'SKILLS' })
    .click();
  await page.screenshot({
    path: 'client/test-results/analysis-results-desktop.png',
    fullPage: true
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const source = await page.locator('.explorer-source').boundingBox();
  const detail = await page.locator('.explorer-detail').boundingBox();
  expect(detail.y).toBeGreaterThan(source.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true
  );
  await page.screenshot({
    path: 'client/test-results/analysis-results-mobile.png',
    fullPage: true
  });
  await page.getByRole('tab', { name: 'Improvements' }).click();
  await expect(page.getByRole('heading', { name: 'Priority recommendations' })).toBeVisible();
  await page.getByRole('tab', { name: 'AI Execution' }).click();
  await expect(page.getByRole('heading', { name: 'Execution details' })).toBeVisible();
  expect(errors).toEqual([]);
});
