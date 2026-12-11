import { test, expect } from '@playwright/test';

test('improves, branches, reanalyzes and tracks learning with synthetic data', async ({
  browser
}) => {
  test.setTimeout(90000);
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value) => {
          window.__syntheticClipboard = value;
        }
      },
      configurable: true
    });
  });
  const origin = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173';
  const headers = { Origin: origin, 'X-CSRF-Protection': '1' };
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Candidate');
  await page.getByLabel('Email address').fill(`phase8-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('synthetic-password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/app$/);
  const resumeResponse = await context.request.post(`${origin}/api/v1/resumes`, {
    headers,
    data: { name: 'Synthetic resume', text: 'SKILLS\nReact\nEXPERIENCE\nBuilt React software' }
  });
  expect(resumeResponse.status()).toBe(201);
  const resume = (await resumeResponse.json()).resume;
  const jobResponse = await context.request.post(`${origin}/api/v1/jobs`, {
    headers,
    data: {
      title: 'Engineer',
      company: 'Example Co',
      description: 'Required React and Python.',
      preferredSkills: []
    }
  });
  expect(jobResponse.status()).toBe(201);
  const job = (await jobResponse.json()).job;
  const analysisResponse = await context.request.post(`${origin}/api/v1/analyses`, {
    headers,
    data: { resumeId: resume._id, jobId: job._id, consent: false }
  });
  expect(analysisResponse.status()).toBe(201);
  const analysis = (await analysisResponse.json()).analysis;
  const versionList = await context.request.get(`${origin}/api/v1/resumes/${resume._id}/versions`);
  const parent = (await versionList.json()).items[0];
  await page
    .getByRole('complementary', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Improvement Studio' })
    .click();
  await page.getByRole('combobox', { name: 'Resume', exact: true }).selectOption(resume._id);
  await page.getByRole('combobox', { name: 'Original version' }).selectOption(parent._id);
  await page.getByRole('button', { name: 'Load version into editor' }).click();
  await page
    .getByRole('combobox', { name: 'Line for suggestion' })
    .selectOption({ label: 'Built React software' });
  await page.getByRole('button', { name: 'Suggest rewrite' }).click();
  await expect(page.getByText('Mock formatting suggestion created; not live AI.')).toBeVisible();
  await page.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByLabel('Editable resume')).toHaveValue(/Built React software\./);
  await page.getByRole('button', { name: 'Undo last change' }).click();
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(page.getByText('Suggestion rejected.')).toBeVisible();
  await page.getByRole('button', { name: 'Undo last change' }).click();
  await page.getByLabel('Edit suggestion').fill('Built React software!');
  await page.getByRole('button', { name: 'Copy improved bullet' }).click();
  await expect(page.getByText('Bullet copied.')).toBeVisible();
  expect(await page.evaluate(() => window.__syntheticClipboard)).toBe('Built React software!');
  await page.getByRole('button', { name: 'Accept', exact: true }).click();
  await page.getByLabel('Version name').fill('Improved test');
  await page.getByLabel('Change summary').fill('Reviewed punctuation');
  await page.getByRole('button', { name: 'Save as new version' }).click();
  await expect(page.getByText('Saved as a new version. The original is unchanged.')).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Re-analyze against the same job as' })
    .selectOption(analysis._id);
  await page.getByRole('button', { name: 'Re-analyze same job' }).click();
  await expect(page).toHaveURL(/\/app\/analysis\?id=/);
  await expect(page.getByRole('heading', { name: 'Evidence and requirements' })).toBeVisible();
  const analyses = (await (await context.request.get(`${origin}/api/v1/analyses?limit=50`)).json())
    .items;
  const improvedAnalysis = analyses.find((item) => item.resumeVersionId);
  expect(improvedAnalysis).toBeTruthy();
  expect(
    (
      await context.request.delete(
        `${origin}/api/v1/resumes/${resume._id}/versions/${improvedAnalysis.resumeVersionId}`,
        { headers }
      )
    ).status()
  ).toBe(409);
  const compatible = await context.request.get(
    `${origin}/api/v1/analysis-comparisons?first=${analysis._id}&second=${improvedAnalysis._id}`
  );
  expect((await compatible.json()).compatible).toBe(true);
  const secondJob = (
    await (
      await context.request.post(`${origin}/api/v1/jobs`, {
        headers,
        data: {
          title: 'Other',
          company: 'Example Co',
          description: 'Required Python.',
          preferredSkills: []
        }
      })
    ).json()
  ).job;
  const otherAnalysis = (
    await (
      await context.request.post(`${origin}/api/v1/analyses`, {
        headers,
        data: { resumeId: resume._id, jobId: secondJob._id, consent: false }
      })
    ).json()
  ).analysis;
  const incompatible = await context.request.get(
    `${origin}/api/v1/analysis-comparisons?first=${analysis._id}&second=${otherAnalysis._id}`
  );
  expect((await incompatible.json()).compatible).toBe(false);
  const branchBody = {
    parentId: parent._id,
    expectedHash: parent.contentHash,
    text: 'SKILLS\nReact\nEXPERIENCE\nBuilt React software.',
    label: 'Concurrent branch',
    changeSummary: 'Synthetic test'
  };
  const branches = await Promise.all([
    context.request.post(`${origin}/api/v1/resumes/${resume._id}/versions`, {
      headers,
      data: branchBody
    }),
    context.request.post(`${origin}/api/v1/resumes/${resume._id}/versions`, {
      headers,
      data: { ...branchBody, label: 'Other branch' }
    })
  ]);
  expect(branches.map((response) => response.status())).toEqual([201, 201]);
  const leaf = (await branches[0].json()).version;
  const parentDelete = await context.request.delete(
    `${origin}/api/v1/resumes/${resume._id}/versions/${parent._id}`,
    { headers }
  );
  expect(parentDelete.status()).toBe(409);
  const [childRace, leafDelete] = await Promise.all([
    context.request.post(`${origin}/api/v1/resumes/${resume._id}/versions`, {
      headers,
      data: {
        parentId: leaf._id,
        expectedHash: leaf.contentHash,
        text: 'SKILLS\nReact\nEXPERIENCE\nBuilt React software?',
        label: 'Race child',
        changeSummary: 'Synthetic race'
      }
    }),
    context.request.delete(`${origin}/api/v1/resumes/${resume._id}/versions/${leaf._id}`, {
      headers
    })
  ]);
  expect([
    [201, 409],
    [409, 204]
  ]).toContainEqual([childRace.status(), leafDelete.status()]);
  if (childRace.status() === 201) {
    const child = (await childRace.json()).version;
    expect(
      (
        await context.request.delete(
          `${origin}/api/v1/resumes/${resume._id}/versions/${child._id}`,
          { headers }
        )
      ).status()
    ).toBe(204);
    expect(
      (
        await context.request.delete(
          `${origin}/api/v1/resumes/${resume._id}/versions/${leaf._id}`,
          { headers }
        )
      ).status()
    ).toBe(204);
  }
  await page.getByRole('link', { name: 'Resume versions' }).click();
  await page.getByRole('combobox', { name: 'Resume', exact: true }).selectOption(resume._id);
  await page.getByRole('combobox', { name: 'Version', exact: true }).selectOption(parent._id);
  await page.getByLabel('Version name').fill('Renamed original');
  await page.getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(page.getByText('Version renamed.')).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Restore as new version' }).click();
  await expect(
    page.getByText('Restored as a new child version. The original resume remains unchanged.')
  ).toBeVisible();
  await page.getByRole('combobox', { name: 'Compare with' }).selectOption(parent._id);
  await expect(page.getByRole('heading', { name: 'Text comparison' })).toBeVisible();
  await page.getByRole('link', { name: 'Skill Intelligence' }).click();
  await page.getByRole('combobox', { name: 'Analysis', exact: true }).selectOption(analysis._id);
  await page.getByRole('textbox', { name: 'Search skills' }).fill('Python');
  await page.getByRole('combobox', { name: 'Filter' }).selectOption('missing');
  const python = page.getByRole('row').filter({ hasText: 'Python' });
  await python.getByText('View evidence').click();
  await expect(python.getByText('No supporting evidence found.')).toBeVisible();
  await python.getByLabel('Learning task completed').check();
  await expect(python.getByLabel('Learning task completed')).toBeChecked();
  await page.reload();
  await page.getByRole('combobox', { name: 'Analysis', exact: true }).selectOption(analysis._id);
  await expect(
    page.getByRole('row').filter({ hasText: 'Python' }).getByLabel('Learning task completed')
  ).toBeChecked();
  await expect(page.getByText(/do not become verified experience/)).toBeVisible();
  if (process.env.TEST_PHASE8_CACHE === '1') {
    const cachedSuggestion = await context.request.post(`${origin}/api/v1/improvements/suggest`, {
      headers,
      data: {
        resumeId: resume._id,
        versionId: parent._id,
        bullet: 'Built React software',
        consent: false
      }
    });
    expect(cachedSuggestion.status()).toBe(200);
    expect((await cachedSuggestion.json()).cached).toBe(true);
  }
  if (process.env.AI_USER_DAILY_REQUEST_CAP === '5') {
    const useLast = await context.request.post(`${origin}/api/v1/improvements/suggest`, {
      headers,
      data: { resumeId: resume._id, versionId: parent._id, bullet: 'React', consent: false }
    });
    expect(useLast.status()).toBe(200);
    const exhausted = await context.request.post(`${origin}/api/v1/improvements/suggest`, {
      headers,
      data: { resumeId: resume._id, versionId: parent._id, bullet: 'SKILLS', consent: false }
    });
    expect(exhausted.status()).toBe(429);
    expect((await exhausted.json()).error.message).toMatch(/limit reached/i);
  }
  const foreign = await browser.newContext();
  const registration = await foreign.request.post(`${origin}/api/v1/auth/register`, {
    headers,
    data: {
      name: 'Synthetic Other',
      email: `phase8-other-${Date.now()}@example.test`,
      password: 'synthetic-password-123'
    }
  });
  expect(registration.status()).toBe(201);
  expect(
    (
      await foreign.request.get(`${origin}/api/v1/resumes/${resume._id}/versions/${parent._id}`)
    ).status()
  ).toBe(404);
  expect(
    (await foreign.request.get(`${origin}/api/v1/skill-intelligence/${analysis._id}`)).status()
  ).toBe(404);
  expect(
    (
      await foreign.request.put(`${origin}/api/v1/learning-tasks`, {
        headers,
        data: { analysisId: analysis._id, skillKey: 'python', completed: true }
      })
    ).status()
  ).toBe(404);
  expect(
    (
      await foreign.request.post(`${origin}/api/v1/improvements/suggest`, {
        headers,
        data: {
          resumeId: resume._id,
          versionId: parent._id,
          bullet: 'Built React software',
          consent: false
        }
      })
    ).status()
  ).toBe(404);
  await foreign.close();
  await context.close();
});
