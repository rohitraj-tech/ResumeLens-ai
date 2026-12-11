import { test, expect } from '@playwright/test';
import PDFDocument from 'pdfkit';

async function createPdf() {
  const doc = new PDFDocument();
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const finished = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
  doc.text('Synthetic PDF content for testing.');
  doc.end();
  return finished;
}

test('saves inputs, restores the draft and protects resources across users', async ({
  browser
}) => {
  test.setTimeout(60000);
  const first = await browser.newContext();
  const page = await first.newPage();
  const email = `phase4-${Date.now()}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Owner');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page
    .getByRole('complementary', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Prepare inputs' })
    .click();
  await page.getByLabel('Choose file').setInputFiles({
    name: 'synthetic.pdf',
    mimeType: 'application/pdf',
    buffer: await createPdf()
  });
  await expect(page.getByLabel('Extracted text or paste your resume')).toHaveValue(
    /Synthetic PDF content for testing/
  );
  await page.getByLabel('Resume name').fill('Synthetic resume');
  await page
    .getByLabel('Extracted text or paste your resume')
    .fill('EXPERIENCE\nBuilt synthetic test software with JavaScript.');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Job title').fill('Test Engineer');
  await page.getByLabel('Company name').fill('Example Company');
  await page
    .getByLabel('Job description')
    .fill('Required JavaScript and Python for synthetic systems.');
  await page.getByLabel('Preferred skills (optional, comma-separated)').fill('JavaScript, Testing');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved to your workspace.')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '2. Job description' }).click();
  await expect(page.getByLabel('Job title')).toHaveValue('Test Engineer');
  await page.getByRole('button', { name: '3. Review' }).click();
  await page.getByRole('button', { name: 'Save resume to library' }).click();
  await expect(page.getByText('Resume saved to your library.')).toBeVisible();
  await page.getByRole('button', { name: 'Save job to library' }).click();
  await expect(page.getByText('Job description saved to your library.')).toBeVisible();
  await page.getByRole('link', { name: 'Analysis', exact: true }).click();
  await page.getByLabel('Saved resume').selectOption({ label: 'Synthetic resume' });
  await page
    .getByLabel('Saved job description')
    .selectOption({ label: 'Test Engineer · Example Company' });
  await page.getByRole('button', { name: 'Run analysis' }).click();
  await expect(page.getByRole('heading', { name: 'Evidence and requirements' })).toBeVisible();
  await expect(page.getByText('Required: 50%')).toBeVisible();
  await page.getByRole('tab', { name: 'Skills' }).click();
  await expect(page.getByText('required · direct')).toBeVisible();
  await page.getByRole('button', { name: /JavaScript.*required.*direct/ }).click();
  await expect(page.locator('.evidence-selected')).toHaveText('JavaScript');
  await page.getByRole('button', { name: 'Python', exact: true }).click();
  await expect(page.getByText('No supporting evidence found.')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const sourceBox = await page.locator('.explorer-source').boundingBox();
  const detailBox = await page.locator('.explorer-detail').boundingBox();
  expect(detailBox.y).toBeGreaterThan(sourceBox.y);
  await page.setViewportSize({ width: 1280, height: 720 });
  if (process.env.AI_DAILY_REQUEST_CAP === '1') {
    await page.getByRole('button', { name: 'Run analysis' }).click();
    await expect(page.getByRole('alert')).toContainText('Daily AI usage limit reached');
  }
  await page.reload();
  await page.getByRole('button', { name: /Mock simulation/ }).click();
  await expect(page.getByRole('heading', { name: 'Evidence and requirements' })).toBeVisible();
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page.getByText('LATEST ESTIMATED JOB MATCH')).toBeVisible();
  await expect(page.getByText('2 distinct required skills')).toBeVisible();
  await page
    .getByRole('complementary', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Resume library' })
    .click();
  await page.getByRole('button', { name: /Synthetic resume/ }).click();
  await expect(page.getByLabel('Resume text')).toHaveValue(
    'EXPERIENCE\nBuilt synthetic test software with JavaScript.'
  );
  await page.reload();
  await expect(page.getByRole('button', { name: /Synthetic resume/ })).toBeVisible();
  await page.getByRole('link', { name: 'Job descriptions' }).click();
  await page.getByRole('button', { name: /Test Engineer/ }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Description', exact: true })
    .fill('Updated synthetic job description.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /Test Engineer/ }).click();
  await expect(page.getByRole('textbox', { name: 'Description', exact: true })).toHaveValue(
    'Updated synthetic job description.'
  );
  const headers = { Origin: 'http://127.0.0.1:5173', 'X-CSRF-Protection': '1' };
  const list = await first.request.get('http://127.0.0.1:5173/api/v1/resumes');
  const item = (await list.json()).items[0];
  const analysisList = await first.request.get('http://127.0.0.1:5173/api/v1/analyses');
  const savedAnalysis = (await analysisList.json()).items[0];
  const jobs = await first.request.get('http://127.0.0.1:5173/api/v1/jobs');
  const job = (await jobs.json()).items[0];
  const duplicate = await first.request.post('http://127.0.0.1:5173/api/v1/resumes', {
    headers,
    data: { name: 'Again', text: 'EXPERIENCE\nBuilt synthetic test software with JavaScript.' }
  });
  expect(duplicate.status()).toBe(409);
  const oversized = await first.request.post('http://127.0.0.1:5173/api/v1/resumes/extract', {
    headers,
    multipart: {
      file: {
        name: 'large.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.alloc(5 * 1024 * 1024 + 1, 65)
      }
    }
  });
  expect(oversized.status()).toBe(413);
  const second = await browser.newContext();
  const secondPage = await second.newPage();
  await secondPage.goto('/register');
  await secondPage.getByLabel('Name', { exact: true }).fill('Synthetic Other');
  await secondPage.getByLabel('Email address').fill(`other-${email}`);
  await secondPage.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await secondPage.getByRole('button', { name: 'Create account' }).click();
  await expect(secondPage).toHaveURL(/\/app$/);
  expect(
    (
      await second.request.get(`http://127.0.0.1:5173/api/v1/analyses/${savedAnalysis._id}`)
    ).status()
  ).toBe(404);
  expect(
    (
      await second.request.delete(`http://127.0.0.1:5173/api/v1/analyses/${savedAnalysis._id}`, {
        headers
      })
    ).status()
  ).toBe(404);
  expect(
    (await second.request.get(`http://127.0.0.1:5173/api/v1/resumes/${item._id}`)).status()
  ).toBe(404);
  expect((await second.request.get(`http://127.0.0.1:5173/api/v1/jobs/${job._id}`)).status()).toBe(
    404
  );
  expect(
    (
      await second.request.delete(`http://127.0.0.1:5173/api/v1/resumes/${item._id}`, { headers })
    ).status()
  ).toBe(404);
  expect(
    (
      await second.request.delete(`http://127.0.0.1:5173/api/v1/jobs/${job._id}`, { headers })
    ).status()
  ).toBe(404);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Item removed.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('No items on this page yet.')).toBeVisible();
  await page.getByRole('link', { name: 'Analysis', exact: true }).click();
  await page.getByRole('button', { name: /Mock simulation/ }).click();
  await expect(page.getByRole('heading', { name: 'Evidence and requirements' })).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete analysis' }).click();
  await expect(page.getByText('No analyses yet.')).toBeVisible();
  await first.close();
  await second.close();
});
