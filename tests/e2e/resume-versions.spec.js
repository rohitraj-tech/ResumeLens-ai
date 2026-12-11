import { expect, test } from '@playwright/test';

test('versions persist, compare only compatible analyses, and support safe actions', async ({
  page
}) => {
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Versions');
  await page.getByLabel('Email address').fill(`versions-ui-${Date.now()}@example.test`);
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
    await create('/resumes', { name: 'Synthetic version resume', text: 'SKILLS\nReact' })
  ).resume;
  const parent = (await (await page.request.get(`/api/v1/resumes/${resume._id}/versions`)).json())
    .items[0];
  const child = (
    await create(`/resumes/${resume._id}/versions`, {
      parentId: parent._id,
      expectedHash: parent.contentHash,
      text: 'SKILLS\nReact\nPython',
      label: 'Expanded skills',
      changeSummary: 'Added supplied skill'
    })
  ).version;
  const leaf = (
    await create(`/resumes/${resume._id}/versions`, {
      parentId: parent._id,
      expectedHash: parent.contentHash,
      text: 'SKILLS\nReact\nTesting',
      label: 'Disposable branch',
      changeSummary: 'Synthetic branch'
    })
  ).version;
  const job = (
    await create('/jobs', {
      title: 'Engineer',
      company: 'Example',
      description: 'Required React and Python.',
      preferredSkills: []
    })
  ).job;
  const other = (
    await create('/jobs', {
      title: 'Other',
      company: 'Example',
      description: 'Required React.',
      preferredSkills: []
    })
  ).job;
  const older = (
    await create('/analyses', {
      resumeId: resume._id,
      resumeVersionId: parent._id,
      jobId: job._id,
      consent: false
    })
  ).analysis;
  const compatible = (
    await create('/analyses', {
      resumeId: resume._id,
      resumeVersionId: child._id,
      jobId: job._id,
      consent: false
    })
  ).analysis;
  const incompatible = (
    await create('/analyses', {
      resumeId: resume._id,
      resumeVersionId: child._id,
      jobId: other._id,
      consent: false
    })
  ).analysis;
  await page
    .getByRole('complementary', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Resume versions' })
    .click();
  await page.getByRole('combobox', { name: 'Resume', exact: true }).selectOption(resume._id);
  await expect(page.getByRole('heading', { name: 'Version timeline' })).toBeVisible();
  await expect(page.getByText('Added supplied skill')).toBeVisible();
  await page.getByRole('button', { name: /Expanded skills/ }).click();
  await expect(page.getByRole('combobox', { name: 'Version', exact: true })).toHaveValue(child._id);
  await page.getByRole('combobox', { name: 'Compare with' }).selectOption(parent._id);
  await expect(page.getByRole('heading', { name: 'Text comparison' })).toBeVisible();
  await expect(page.locator('.version-diff ins')).toContainText('Python');
  await page.getByLabel('Comparison version analysis').selectOption(older._id);
  await page.getByLabel('Selected version analysis').selectOption(compatible._id);
  await expect(page.getByRole('heading', { name: 'Skill coverage comparison' })).toBeVisible();
  await expect(page.locator('.version-coverage').first()).toContainText('50% → 100%');
  await page.getByLabel('Selected version analysis').selectOption(incompatible._id);
  await expect(
    page.getByText('Scores require the same job description, scoring version, and weights.')
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Skill coverage comparison' })).toHaveCount(0);
  await page.getByLabel('Selected version analysis').selectOption(compatible._id);
  await expect(page.getByRole('heading', { name: 'Skill coverage comparison' })).toBeVisible();
  await page.screenshot({ path: 'client/test-results/versions-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true
  );
  await page.screenshot({ path: 'client/test-results/versions-mobile.png', fullPage: true });
  await page.getByLabel('Version name').fill('Renamed snapshot');
  await page.getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(page.getByText('Version renamed.')).toBeVisible();
  await page.reload();
  await page.getByRole('combobox', { name: 'Resume', exact: true }).selectOption(resume._id);
  await expect(page.getByRole('button', { name: /Renamed snapshot/ })).toBeVisible();
  await page.getByRole('combobox', { name: 'Version', exact: true }).selectOption(child._id);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete version' }).click();
  await expect(page.getByRole('alert')).toContainText('Delete associated analyses');
  await page.getByRole('combobox', { name: 'Version', exact: true }).selectOption(parent._id);
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Restore as new version' }).click();
  await expect(
    page.getByText('Restored as a new child version. The original resume remains unchanged.')
  ).toHaveCount(0);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Restore as new version' }).click();
  await expect(
    page.getByText('Restored as a new child version. The original resume remains unchanged.')
  ).toBeVisible();
  await page.getByRole('combobox', { name: 'Version', exact: true }).selectOption(leaf._id);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete version' }).click();
  await expect(page.getByText('Version deleted.')).toBeVisible();
  const original = await page.request.get(`/api/v1/resumes/${resume._id}/versions/${parent._id}`);
  expect((await original.json()).version.text).toBe('SKILLS\nReact');
  expect(errors).toEqual([]);
});
