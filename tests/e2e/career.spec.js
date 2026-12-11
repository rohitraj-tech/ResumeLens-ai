import { test, expect } from '@playwright/test';

test('builds a resume from supplied facts and searches labeled job results', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Career');
  await page.getByLabel('Email address').fill(`career-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page
    .getByRole('complementary', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Improvement Studio' })
    .click();
  await page.getByLabel('Full name').fill('Synthetic Candidate');
  await page.getByLabel('Target role').fill('React developer');
  await page.getByLabel('Skills', { exact: true }).fill('React, JavaScript');
  await page.getByLabel('Projects', { exact: true }).fill('Built a fictional portfolio.');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByLabel('Review and edit your draft')).toHaveValue(
    /Built a fictional portfolio/
  );
  await page.getByRole('button', { name: 'Save to resume library' }).click();
  await expect(page.getByText('Saved.', { exact: false }).first()).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Resume', exact: true })
    .selectOption({ label: 'Synthetic Candidate resume' });
  await expect(page.getByLabel('Original version').locator('option')).toHaveCount(2);
  const version = await page
    .getByLabel('Original version')
    .locator('option')
    .nth(1)
    .getAttribute('value');
  await page.getByLabel('Original version').selectOption(version);
  await page.getByRole('button', { name: 'Load version into editor' }).click();
  await page.getByRole('button', { name: 'Suggest improvements for up to 5 lines' }).click();
  await expect(page.getByText(/suggestions ready/)).toBeVisible();
  await expect(page.getByText('Mock simulation', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Accept', exact: true }).first().click();
  await expect(
    page.getByText('Suggestion accepted. Review the draft before saving.')
  ).toBeVisible();
  await page.route('**/api/v1/opportunities/india?*', async (route) =>
    route.fulfill({
      json: {
        source: 'Youth4work',
        page: 1,
        hasMore: false,
        items: [
          {
            title: 'React Developer',
            company: 'Synthetic Example',
            location: 'India',
            type: 'full-time',
            url: 'https://www.cos.youth4work.com/jobs/synthetic',
            skillMatches: ['react']
          }
        ]
      }
    })
  );
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('link', { name: 'Job opportunities' }).click();
  await page.getByLabel('Role or field of interest').fill('React developer');
  await expect(page.getByLabel('Use a saved resume (optional)')).toContainText(
    'Synthetic Candidate resume'
  );
  await page
    .getByLabel('Use a saved resume (optional)')
    .selectOption({ label: 'Synthetic Candidate resume' });
  await page.getByRole('button', { name: 'Find openings' }).click();
  await expect(page.getByText('Synthetic Example', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View opening' })).toHaveAttribute(
    'href',
    'https://www.cos.youth4work.com/jobs/synthetic'
  );
  await expect(page.getByRole('link', { name: /Search LinkedIn Jobs/ })).toHaveAttribute(
    'href',
    /linkedin\.com\/jobs\/search/
  );
});
