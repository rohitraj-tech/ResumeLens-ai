import { test, expect } from '@playwright/test';
import PDFDocument from 'pdfkit';

async function syntheticPdf() {
  const doc = new PDFDocument();
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
  doc.text('EXPERIENCE\nBuilt synthetic React software');
  doc.end();
  return done;
}
test('complete synthetic journey from registration through report and logout', async ({ page }) => {
  test.setTimeout(90000);
  const email = `journey-${Date.now()}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Journey');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.locator('.user-menu summary').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Prepare inputs' }).first().click();
  await page.getByLabel('Choose file').setInputFiles({
    name: 'synthetic.pdf',
    mimeType: 'application/pdf',
    buffer: await syntheticPdf()
  });
  await expect(page.getByLabel('Extracted text or paste your resume')).toHaveValue(/React/, {
    timeout: 20000
  });
  await page.getByLabel('Resume name').fill('Journey resume');
  await page
    .getByLabel('Extracted text or paste your resume')
    .fill('EXPERIENCE\nBuilt synthetic React software');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Job title').fill('Engineer');
  await page.getByLabel('Company name').fill('Example');
  await page.getByLabel('Job description').fill('Required React and Python');
  await page.getByRole('button', { name: '3. Review' }).click();
  await page.getByRole('button', { name: 'Save resume to library' }).click();
  await page.getByRole('button', { name: 'Save job to library' }).click();
  await page.getByRole('link', { name: 'Analysis', exact: true }).click();
  await page.getByLabel('Saved resume').selectOption({ label: 'Journey resume' });
  await page.getByLabel('Saved job description').selectOption({ label: 'Engineer · Example' });
  await page.getByRole('button', { name: 'Run analysis', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Evidence and requirements' })).toBeVisible();
  await page.getByRole('tab', { name: 'Skills' }).click();
  await page.getByRole('button', { name: /React.*required.*direct/ }).click();
  await expect(page.locator('.evidence-selected')).toHaveText('React');
  await page.getByRole('link', { name: 'Improvement Studio' }).click();
  await page
    .getByRole('combobox', { name: 'Resume', exact: true })
    .selectOption({ label: 'Journey resume' });
  const versions = page.getByRole('combobox', { name: 'Original version' });
  await expect(versions.locator('option')).toHaveCount(2);
  const parentId = await versions.locator('option').nth(1).getAttribute('value');
  await versions.selectOption(parentId);
  await page.getByRole('button', { name: 'Load version into editor' }).click();
  await page
    .getByRole('combobox', { name: 'Line for suggestion' })
    .selectOption({ label: 'Built synthetic React software' });
  await page.getByRole('button', { name: 'Suggest rewrite' }).click();
  await page.getByRole('button', { name: 'Accept', exact: true }).click();
  await page.getByLabel('Version name').fill('Journey improved');
  await page.getByLabel('Change summary').fill('Reviewed punctuation');
  await page.getByRole('button', { name: 'Save as new version' }).click();
  await expect(page.getByText('Saved as a new version. The original is unchanged.')).toBeVisible();
  await page.getByRole('link', { name: 'Resume versions' }).click();
  await page
    .getByRole('combobox', { name: 'Resume', exact: true })
    .selectOption({ label: 'Journey resume' });
  const versionSelect = page.getByRole('combobox', { name: 'Version', exact: true });
  const improvedId = await versionSelect
    .locator('option')
    .filter({ hasText: 'Journey improved' })
    .getAttribute('value');
  await versionSelect.selectOption(improvedId);
  await page.getByRole('combobox', { name: 'Compare with' }).selectOption(parentId);
  await expect(page.getByRole('heading', { name: 'Text comparison' })).toBeVisible();
  await page.getByRole('link', { name: 'History & reports' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: 'PDF', exact: true }).first().click();
  expect((await downloadPromise).suggestedFilename()).toMatch(/\.pdf$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Engineer.*Example/ })).toBeVisible();
  await page.locator('.user-menu summary').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
});
