import { expect, test } from '@playwright/test';

test('studio handles quota errors, unsaved edits and responsive diff review', async ({ page }) => {
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Studio');
  await page.getByLabel('Email address').fill(`studio-ui-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app$/);
  const headers = { Origin: new URL(page.url()).origin, 'X-CSRF-Protection': '1' };
  const resumeResponse = await page.request.post('/api/v1/resumes', {
    headers,
    data: {
      name: 'Synthetic studio resume',
      text: 'EXPERIENCE\nBuilt React software for a product team'
    }
  });
  expect(resumeResponse.status()).toBe(201);
  const resume = (await resumeResponse.json()).resume;
  const versions = (await (await page.request.get(`/api/v1/resumes/${resume._id}/versions`)).json())
    .items;
  await page
    .getByRole('complementary', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Improvement Studio' })
    .click();
  await page.getByRole('combobox', { name: 'Resume', exact: true }).selectOption(resume._id);
  await page.getByRole('combobox', { name: 'Original version' }).selectOption(versions[0]._id);
  await page.getByRole('button', { name: 'Load version into editor' }).click();
  await page
    .getByRole('combobox', { name: 'Line for suggestion' })
    .selectOption({ label: 'Built React software for a product team' });
  let attempts = 0;
  await page.route('**/api/v1/improvements/suggest', async (route) => {
    attempts++;
    if (attempts === 1)
      return route.fulfill({
        status: 429,
        json: {
          error: {
            message: 'Daily AI usage limit reached. Your inputs remain saved; try again tomorrow.'
          }
        }
      });
    return route.continue();
  });
  await page.getByRole('button', { name: 'Suggest rewrite' }).click();
  await expect(page.getByRole('alert')).toContainText('Daily AI usage limit reached');
  await page.getByRole('button', { name: 'Suggest rewrite' }).click();
  await expect(page.getByText('Mock formatting suggestion created; not live AI.')).toBeVisible();
  await expect(page.getByText('Why this change')).toBeVisible();
  await expect(page.getByLabel('Suggestion comparison').locator('ins')).toHaveText('.');
  await page.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByText('Unsaved changes')).toBeVisible();
  expect(
    await page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    })
  ).toBe(true);
  await expect(page.locator('.studio-source')).toHaveText(
    'EXPERIENCE\nBuilt React software for a product team'
  );
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('combobox', { name: 'Original version' }).selectOption('');
  await expect(page.getByRole('combobox', { name: 'Original version' })).toHaveValue(
    versions[0]._id
  );
  page.once('dialog', (dialog) => dialog.dismiss());
  await page
    .getByRole('complementary', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Overview' })
    .click();
  await expect(page).toHaveURL(/\/app\/studio$/);
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.evaluate(() => window.history.back());
  await expect(page).toHaveURL(/\/app\/studio$/);
  await expect(page.getByText('Unsaved changes')).toBeVisible();
  await page.screenshot({
    path: 'client/test-results/improvement-studio-desktop.png',
    fullPage: true
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const panes = page.locator('.studio-pane');
  expect((await panes.nth(1).boundingBox()).y).toBeGreaterThan(
    (await panes.nth(0).boundingBox()).y
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true
  );
  await page.screenshot({
    path: 'client/test-results/improvement-studio-mobile.png',
    fullPage: true
  });
  await page.getByRole('button', { name: 'Undo last change' }).click();
  await expect(page.getByLabel('Editable resume')).toHaveValue(
    'EXPERIENCE\nBuilt React software for a product team'
  );
  await page.getByRole('button', { name: 'Suggest improvements for up to 5 lines' }).click();
  await expect(page.getByText('1 suggestions ready. Review each before accepting.')).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.evaluate(() => window.history.back());
  await expect(page).toHaveURL(/\/app$/);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => window.history.forward());
  await expect(page).toHaveURL(/\/app\/studio$/);
  await page
    .getByRole('complementary', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Overview' })
    .click();
  await expect(page).toHaveURL(/\/app$/);
  await page.evaluate(() => window.history.back());
  await expect(page).toHaveURL(/\/app\/studio$/);
  await page.getByRole('combobox', { name: 'Resume', exact: true }).selectOption(resume._id);
  await page.getByRole('combobox', { name: 'Original version' }).selectOption(versions[0]._id);
  await page.getByRole('button', { name: 'Load version into editor' }).click();
  await page.getByLabel('Editable resume').fill('Synthetic unsaved edit');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.evaluate(() => window.history.forward());
  await expect(page).toHaveURL(/\/app\/studio$/);
  await expect(page.getByLabel('Editable resume')).toHaveValue('Synthetic unsaved edit');
  page.once('dialog', (dialog) => dialog.accept());
  await page.evaluate(() => window.history.forward());
  await expect(page).toHaveURL(/\/app$/);
  expect(errors).toEqual([]);
});
