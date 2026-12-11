// Run only against a disposable local test database and mock provider.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const origin = process.env.SMOKE_ORIGIN || 'http://127.0.0.1:5173';
const api = process.env.SMOKE_API || 'http://127.0.0.1:4000/api/v1';
async function request(path, { method = 'GET', body, cookie } = {}) {
  return fetch(`${api}${path}`, {
    method,
    headers: {
      Origin: origin,
      'X-CSRF-Protection': '1',
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
}
async function user() {
  const response = await request('/auth/register', {
    method: 'POST',
    body: {
      name: 'Synthetic Test',
      email: `${randomUUID()}@example.test`,
      password: 'synthetic-password-123'
    }
  });
  assert.equal(response.status, 201);
  return response.headers.get('set-cookie').split(';')[0];
}
const cookie = await user();
const other = await user();
const resume = await request('/resumes', {
  method: 'POST',
  cookie,
  body: { name: 'Synthetic', text: 'SKILLS\nReact' }
});
assert.equal(resume.status, 201);
const resumeId = (await resume.json()).resume._id;
const job = await request('/jobs', {
  method: 'POST',
  cookie,
  body: {
    title: 'Platform Engineer',
    company: 'Example',
    description: 'Required React and Python',
    preferredSkills: []
  }
});
assert.equal(job.status, 201);
const jobId = (await job.json()).job._id;
const first = await request('/analyses', { method: 'POST', cookie, body: { resumeId, jobId } });
assert.equal(first.status, 201);
const analysisId = (await first.json()).analysis._id;
for (const format of ['pdf', 'csv', 'json']) {
  const response = await request(`/analyses/${analysisId}/report/${format}`, { cookie });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-disposition'), /attachment/);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (format === 'pdf') {
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
    assert.match(bytes.subarray(-32).toString(), /%%EOF/);
  }
  if (format === 'csv') assert.match(bytes.toString(), /React/);
  if (format === 'json') assert.equal(JSON.parse(bytes.toString()).analysis._id, analysisId);
  assert.equal(
    (await request(`/analyses/${analysisId}/report/${format}`, { cookie: other })).status,
    404
  );
}
const history = await request('/analyses?status=completed&search=platform', { cookie });
assert.equal((await history.json()).total, 1);
const failed = await request('/analyses', { method: 'POST', cookie, body: { resumeId, jobId } });
assert.equal(failed.status, 429);
const failures = await request('/analyses?status=failed&search=platform', { cookie });
const failureList = await failures.json();
assert.equal(failureList.total, 1);
assert.equal(
  (
    await request(`/analysis-failures/${failureList.items[0]._id}`, {
      method: 'DELETE',
      cookie: other
    })
  ).status,
  404
);
assert.equal(
  (await request(`/analysis-failures/${failureList.items[0]._id}`, { method: 'DELETE', cookie }))
    .status,
  204
);
const profile = await request('/account/profile', {
  method: 'PATCH',
  cookie,
  body: { name: 'Updated Synthetic' }
});
assert.equal((await profile.json()).user.name, 'Updated Synthetic');
assert.equal(
  (await request('/account/cache/clear', { method: 'POST', cookie, body: {} })).status,
  204
);
assert.equal(
  (
    await request('/account/password', {
      method: 'POST',
      cookie,
      body: { currentPassword: 'synthetic-password-123', newPassword: 'synthetic-password-456' }
    })
  ).status,
  204
);
console.log('Synthetic API smoke passed: reports, ownership, failed history and account settings.');
