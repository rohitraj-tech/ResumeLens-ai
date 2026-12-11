import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

test('render implemented routes across six viewport widths using synthetic data', async ({
  page
}) => {
  test.setTimeout(180000);
  const origin = new URL(test.info().project.use.baseURL).origin;
  const headers = { Origin: origin, 'X-CSRF-Protection': '1' };
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.route('**/api/v1/opportunities**', (route) =>
    route.fulfill({
      json: { source: 'Synthetic test fixture', page: 1, hasMore: false, items: [] }
    })
  );
  await mkdir('docs/screenshots/ui-audit', { recursive: true });
  for (const width of [360, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, path] of [
      ['login', '/login'],
      ['register', '/register']
    ]) {
      await page.goto(path);
      await page.screenshot({
        path: `docs/screenshots/ui-audit/${name}-${width}.png`,
        fullPage: true,
        animations: 'disabled'
      });
    }
  }
  await page.goto('/');
  const registered = await page.request.post('/api/v1/auth/register', {
    headers,
    data: {
      name: 'Synthetic UI Audit',
      email: `matrix-${Date.now()}@example.test`,
      password: 'synthetic-password-123'
    }
  });
  expect(registered.status()).toBe(201);
  const create = async (path, data) => {
    const response = await page.request.post(`/api/v1${path}`, { headers, data });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const resume = (
    await create('/resumes', {
      name: 'Synthetic audit resume',
      text: 'EXPERIENCE\nBuilt synthetic React software\nSKILLS\nReact'
    })
  ).resume;
  const job = (
    await create('/jobs', {
      title: 'Audit engineer',
      company: 'Example',
      description: 'Required React and Python.',
      preferredSkills: []
    })
  ).job;
  const analysis = (
    await create('/analyses', { resumeId: resume._id, jobId: job._id, consent: false })
  ).analysis;
  const routes = [
    ['landing', '/'],
    ['overview', '/app'],
    ['prepare', '/app/prepare'],
    ['resumes', '/app/resumes'],
    ['jobs', '/app/jobs'],
    ['analysis', `/app/analysis?id=${analysis._id}`],
    ['skills', `/app/skills?id=${analysis._id}`],
    ['versions', '/app/versions'],
    ['studio', '/app/studio'],
    ['opportunities', '/app/opportunities'],
    ['lab', '/app/lab'],
    ['history', '/app/history'],
    ['settings', '/app/settings']
  ];
  const failures = [];
  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, path] of routes) {
      await page.goto(path);
      await expect(page.locator('main').first()).toBeVisible();
      await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
      const size = await page.evaluate(() => ({
        document: document.documentElement.scrollWidth,
        viewport: innerWidth
      }));
      if (size.document > size.viewport + 1)
        failures.push(`${name} at ${width}: ${size.document}px`);
      if (name === 'analysis') {
        const overlap = await page
          .locator('.analysis-result > .section-label')
          .evaluate((label) => {
            const version = label.querySelector('span').getBoundingClientRect();
            const text = document.createRange();
            text.selectNodeContents(label.firstChild);
            return [...text.getClientRects()].some(
              (rect) =>
                rect.right > version.left &&
                rect.left < version.right &&
                rect.bottom > version.top &&
                rect.top < version.bottom
            );
          });
        if (overlap) failures.push(`analysis provider and version overlap at ${width}`);
      }
      if ([360, 1920].includes(width)) {
        await page.locator('img[loading="lazy"]').evaluateAll(async (images) => {
          await Promise.all(
            images.map((image) => {
              image.loading = 'eager';
              return image.decode().catch(() => {});
            })
          );
        });
        await page.screenshot({
          path: `docs/screenshots/ui-audit/${name}-${width}.png`,
          fullPage: true,
          animations: 'disabled'
        });
      }
    }
  }
  expect(errors, 'Unexpected page or console errors').toEqual([]);
  expect(failures, 'Pages with horizontal viewport overflow').toEqual([]);
});
