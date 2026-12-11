import { expect, test } from '@playwright/test';

for (const width of [390, 1280]) {
  test(`dashboard and job listings are usable at ${width}px`, async ({
    page,
    context
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/register');
    await page.getByLabel('Name', { exact: true }).fill('Synthetic Dashboard');
    await page.getByLabel('Email address').fill(`dashboard-${width}-${Date.now()}@example.test`);
    await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/app$/);
    const origin = 'http://127.0.0.1:5173';
    const headers = { Origin: origin, 'X-CSRF-Protection': '1' };
    const resume = await context.request.post(`${origin}/api/v1/resumes`, {
      headers,
      data: {
        name: 'Synthetic resume',
        text: 'SKILLS\nReact\nPROJECTS\nBuilt a demo React application.'
      }
    });
    const job = await context.request.post(`${origin}/api/v1/jobs`, {
      headers,
      data: {
        title: 'Developer',
        company: 'Synthetic',
        description: 'Required React and Python',
        preferredSkills: []
      }
    });
    expect(resume.status()).toBe(201);
    expect(job.status()).toBe(201);
    await page.goto('/app/analysis');
    await page.getByLabel('Saved resume').selectOption({ label: 'Synthetic resume' });
    await page.getByLabel('Saved job description').selectOption({ label: 'Developer · Synthetic' });
    await page.getByRole('button', { name: 'Run analysis', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Where you stand' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What to improve' })).toBeVisible();
    await expect(page.getByRole('img', { name: /Direct:.*Missing:/ })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('dashboard.png'),
      fullPage: true,
      animations: 'disabled'
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
    ).toBe(true);
    await page.route('**/api/v1/opportunities/india?*', (route) => {
      const url = new URL(route.request().url());
      const number = Number(url.searchParams.get('page'));
      return route.fulfill({
        json: {
          source: 'Youth4work',
          page: number,
          hasMore: number === 1,
          items: [
            {
              title: `Synthetic engineer ${number}`,
              company: 'Example',
              location: 'Pune',
              type: 'full-time',
              url: `https://www.cos.youth4work.com/jobs/${number}`,
              skillMatches: []
            }
          ]
        }
      });
    });
    await page.goto('/app/opportunities');
    await expect(page.getByRole('heading', { name: 'Synthetic engineer 1' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'View opening' })).toHaveAttribute(
      'href',
      'https://www.cos.youth4work.com/jobs/1'
    );
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Synthetic engineer 2' })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('jobs.png'),
      fullPage: true,
      animations: 'disabled'
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
    ).toBe(true);
  });
}
