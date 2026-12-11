import { expect, test } from '@playwright/test';
import PDFDocument from 'pdfkit';

async function createPdf() {
  const doc = new PDFDocument();
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
  doc.text('SKILLS\nJavaScript React');
  doc.end();
  return done;
}

test('guided analysis validates input, recovers from failure and opens a saved result', async ({
  page
}) => {
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Workflow');
  await page.getByLabel('Email address').fill(`workflow-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('link', { name: 'Prepare inputs' }).first().click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toContainText('Enter a resume name');
  await page
    .getByLabel('Choose file')
    .setInputFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('invalid') });
  await expect(page.getByRole('alert')).toContainText('valid PDF or DOCX');
  await page.getByLabel('Choose file').setInputFiles({
    name: 'corrupt.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('bad content')
  });
  await expect(page.getByRole('alert')).toContainText('signature is invalid');
  await page.getByRole('button', { name: 'Retry upload' }).click();
  await expect(page.getByRole('alert')).toContainText('signature is invalid');
  await page.getByLabel('Choose file').setInputFiles({
    name: 'synthetic.pdf',
    mimeType: 'application/pdf',
    buffer: await createPdf()
  });
  await expect(page.getByLabel('Extracted text or paste your resume')).toHaveValue(/JavaScript/);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toContainText('job title, company and job description');
  await page.getByLabel('Job title').fill('Synthetic Engineer');
  await page.getByLabel('Company name').fill('Example');
  await page.getByLabel('Job description').fill('Required JavaScript and Python.');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Mock simulation · not live AI')).toBeVisible();
  await page.screenshot({
    path: 'client/test-results/analysis-workflow-desktop.png',
    fullPage: true
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true
  );
  await page.screenshot({
    path: 'client/test-results/analysis-workflow-mobile.png',
    fullPage: true
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole('button', { name: 'Edit job description' }).click();
  await expect(page.getByLabel('Job description')).toHaveValue('Required JavaScript and Python.');
  await page.getByRole('button', { name: 'Continue' }).click();
  let requests = 0;
  await page.route('**/api/v1/analyses', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    requests += 1;
    if (requests === 1)
      return route.fulfill({
        status: 502,
        json: { error: { message: 'AI analysis could not be completed. Please retry.' } }
      });
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fulfill({ response });
  });
  await page.getByRole('button', { name: 'Start analysis' }).click({ clickCount: 2 });
  await expect(page.getByRole('alert')).toContainText('AI analysis could not be completed');
  await page.getByRole('button', { name: 'Retry analysis' }).click();
  await expect(page.getByText(/Submitting your saved inputs/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Evidence and requirements' })).toBeVisible();
  expect(requests).toBe(2);
  expect(errors).toEqual([]);
});

test('duplicate saved resume is reused and background status survives refresh', async ({
  page
}) => {
  test.setTimeout(60000);
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Queue');
  await page.getByLabel('Email address').fill(`workflow-queue-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('link', { name: 'Prepare inputs' }).first().click();
  await page.getByLabel('Resume name').fill('Synthetic resume');
  await page.getByLabel('Extracted text or paste your resume').fill('SKILLS\nReact and JavaScript');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Job title').fill('Engineer');
  await page.getByLabel('Company name').fill('Example');
  await page.getByLabel('Job description').fill('Required React.');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Save resume to library' }).click();
  await expect(page.getByText('Resume saved to your library.')).toBeVisible();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved to your workspace.')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '3. Review' }).click();
  const jobId = '11111111-1111-4111-8111-111111111111';
  let state = 'queued';
  await page.route('**/api/v1/analysis-jobs**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/cancel')) {
      state = 'cancelled';
      return route.fulfill({ json: { job: { _id: jobId, status: state } } });
    }
    if (route.request().method() === 'POST') return route.fulfill({ status: 202, json: { jobId } });
    return route.fulfill({
      json: {
        job: {
          _id: jobId,
          status: state,
          resumeId: '507f1f77bcf86cd799439011',
          jobDescriptionId: '507f1f77bcf86cd799439012'
        }
      }
    });
  });
  await page.getByRole('button', { name: 'Run in background' }).click();
  await expect(page).toHaveURL(/\?job=/);
  await expect(page.getByText('Background job: queued')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Background job: queued')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel queued job' }).click();
  await expect(page.getByText('Background job: cancelled')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry background analysis' })).toBeVisible();
});
