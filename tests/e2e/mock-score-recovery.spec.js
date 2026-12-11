import { expect, test } from '@playwright/test';

test('explains unavailable mock scores and scores explicit multiline requirements', async ({
  page
}) => {
  const origin = new URL(test.info().project.use.baseURL).origin;
  const headers = { Origin: origin, 'X-CSRF-Protection': '1' };
  await page.goto('/register');
  const registration = await page.request.post('/api/v1/auth/register', {
    headers,
    data: {
      name: 'Synthetic Score Test',
      email: `score-recovery-${Date.now()}@example.test`,
      password: 'synthetic-password-123'
    }
  });
  expect(registration.status()).toBe(201);
  const create = async (path, data) => {
    const response = await page.request.post(`/api/v1${path}`, { headers, data });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const resume = (await create('/resumes', { name: 'Synthetic', text: 'SKILLS\nJava CSS' })).resume;
  const unclear = (
    await create('/jobs', {
      title: 'Engineer',
      company: 'Example',
      description: 'We use Java.',
      preferredSkills: []
    })
  ).job;
  const first = (await create('/analyses', { resumeId: resume._id, jobId: unclear._id })).analysis;
  await page.goto(`/app/analysis?id=${first._id}`);
  await expect(page.getByRole('heading', { name: 'Score unavailable' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'How to get a score' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Edit job description/ })).toBeVisible();
  const clear = (
    await create('/jobs', {
      title: 'Engineer',
      company: 'Example',
      description: 'Required skills:\n- Java\n- Docker\nPreferred skills:\n- CSS',
      preferredSkills: []
    })
  ).job;
  const second = (await create('/analyses', { resumeId: resume._id, jobId: clear._id })).analysis;
  expect(Number.isFinite(second.scoring.total)).toBe(true);
  await page.goto(`/app/analysis?id=${second._id}`);
  await expect(page.getByText('A clearer view of your fit.')).toBeVisible();
  await page.getByRole('tab', { name: 'Improvements' }).click();
  await expect(page.getByRole('link', { name: /Open Improvement Studio/ })).toBeVisible();
  await expect(
    page.getByText(/Mock mode does not generate personalized AI rewrites/)
  ).toBeVisible();
  await page.goto('/app');
  const checklist = page.getByRole('region', { name: 'What to add or review' });
  await expect(checklist).toContainText('Docker');
  await expect(checklist).toContainText('required · missing');
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true
  );
  await checklist.getByRole('link', { name: 'Review analysis →' }).click();
  await expect(page).toHaveURL(new RegExp(`/app/analysis\\?id=${second._id}`));
  await page.getByRole('button', { name: 'Review evidence for Docker →' }).click();
  await expect(page.getByText('No supporting evidence found.')).toBeVisible();
});
