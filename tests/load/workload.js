import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { SharedArray } from 'k6/data';

const fixtures = new SharedArray('synthetic users', () => JSON.parse(open('./.fixtures.json')));
const pdf = open('./.synthetic.pdf', 'b');
const base = __ENV.BASE_URL || 'http://127.0.0.1:4000';
const origin = __ENV.LOAD_ORIGIN || 'http://127.0.0.1:5173';
const unexpected = new Rate('unexpected_failures');
const rejections429 = new Counter('http_429_total');
const unavailable503 = new Counter('http_503_total');
const parserBusy = new Counter('parser_busy_503');
const queueUnavailable = new Counter('queue_unavailable_503');
const accepted = new Counter('accepted_jobs');
const submissions = new Counter('submission_requests');
const submission429 = new Counter('submission_429');
const submission503 = new Counter('submission_503');
const coalesced = new Counter('coalesced_submissions');
const pendingAtPollLimit = new Counter('jobs_unresolved_after_polling');
const failedJobs = new Counter('observed_failed_jobs');
const completions = new Counter('observed_completed_jobs');
const ownershipFailures = new Counter('ownership_failures');
const ordinaryLatency = new Trend('ordinary_api_latency', true);
const submissionLatency = new Trend('job_submission_latency', true);
const uploadLatency = new Trend('upload_latency', true);
const reportLatency = new Trend('report_latency', true);
const completionLatency = new Trend('observed_completion_latency', true);
const queueWait = new Trend('observed_first_queue_wait', true);

export const commonOptions = {
  summaryTrendStats: ['avg', 'med', 'p(50)', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    unexpected_failures: ['rate<0.01'],
    ordinary_api_latency: ['p(95)<500'],
    job_submission_latency: ['p(95)<1000'],
    ownership_failures: ['count==0']
  }
};
export function setup() {
  if (__ENV.ALLOW_LOAD_TEST !== '1' || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base))
    throw new Error('Load tests require ALLOW_LOAD_TEST=1 and a local HTTP target.');
  if (!fixtures.length) throw new Error('Synthetic test fixtures are required.');
  const response = http.get(`${base}/api/v1/analysis/config`, {
    headers: { Cookie: fixtures[0].cookie, Origin: origin }
  });
  if (response.status !== 200 || response.json('provider') !== 'mock')
    throw new Error('Load testing requires an authenticated mock-provider server.');
}
function headers(user) {
  return { Cookie: user.cookie, Origin: origin, 'X-CSRF-Protection': '1' };
}
function observe(response, category = 'ordinary') {
  let code = '';
  if (response.status >= 400) {
    try {
      code = response.json('error.code') || '';
    } catch {
      code = '';
    }
  }
  const rejected =
    (response.status === 429 &&
      ['RATE_LIMITED', 'QUEUE_FULL', 'AI_QUOTA_EXHAUSTED', 'AI_PROVIDER_QUOTA'].includes(code)) ||
    (response.status === 503 && ['PARSER_BUSY', 'QUEUE_UNAVAILABLE', 'QUEUE_BUSY'].includes(code));
  if (response.status === 429) rejections429.add(1);
  if (response.status === 503) unavailable503.add(1);
  if (response.status === 503 && code === 'PARSER_BUSY') parserBusy.add(1);
  if (response.status === 503 && ['QUEUE_UNAVAILABLE', 'QUEUE_BUSY'].includes(code))
    queueUnavailable.add(1);
  const isUnexpected = !(response.status >= 200 && response.status < 400) && !rejected;
  unexpected.add(isUnexpected);
  if (isUnexpected) {
    const safeCode = /^[A-Z0-9_]{1,64}$/.test(code) ? code : 'UNAVAILABLE';
    const url = response.url || '';
    const operation = url.includes('/analysis-jobs/')
      ? 'job_status'
      : url.includes('/analyses/')
        ? 'analysis_detail'
        : category;
    console.warn(`Unexpected ${operation} response: status=${response.status} code=${safeCode}`);
  }
  if (category === 'ordinary' && response.status >= 200 && response.status < 300)
    ordinaryLatency.add(response.timings.duration);
  if (category === 'upload' && response.status >= 200 && response.status < 300)
    uploadLatency.add(response.timings.duration);
  if (category === 'report' && response.status >= 200 && response.status < 300)
    reportLatency.add(response.timings.duration);
  if (category === 'submission' && response.status === 202) {
    submissionLatency.add(response.timings.duration);
    accepted.add(1);
  }
  return response;
}
function submit(user) {
  const start = Date.now();
  submissions.add(1);
  const response = observe(
    http.post(
      `${base}/api/v1/analysis-jobs`,
      JSON.stringify({ resumeId: user.resumeId, jobId: user.jobId }),
      {
        headers: { ...headers(user), 'Content-Type': 'application/json' },
        tags: { operation: 'submit' }
      }
    ),
    'submission'
  );
  if (response.status === 429) submission429.add(1);
  if (response.status === 503) submission503.add(1);
  if (response.status !== 202) return;
  if (response.json('coalesced')) coalesced.add(1);
  const id = response.json('jobId');
  if (/^[0-9a-f-]{36}$/i.test(id)) console.info(`accepted_synthetic_job=${id}`);
  let finished = false;
  for (let i = 0; i < 4; i++) {
    sleep(1);
    const status = observe(
      http.get(`${base}/api/v1/analysis-jobs/${id}`, {
        headers: headers(user),
        tags: { operation: 'job_status' }
      })
    );
    if (status.status === 200 && status.json('job.status') === 'completed') {
      completions.add(1);
      completionLatency.add(Date.now() - start);
      finished = true;
      const detail = observe(
        http.get(`${base}/api/v1/analyses/${status.json('job.analysisId')}`, {
          headers: headers(user),
          tags: { operation: 'completed_analysis' }
        })
      );
      if (detail.status === 200) {
        const events = detail.json('execution.events') || [];
        const event = events.find((item) => item.stage === 'queue_waiting');
        if (event && Number.isFinite(event.durationMs)) queueWait.add(event.durationMs);
      }
      break;
    }
    if (status.status === 200 && ['failed', 'cancelled'].includes(status.json('job.status'))) {
      failedJobs.add(1);
      finished = true;
      break;
    }
  }
  if (!finished) pendingAtPollLimit.add(1);
}
export function burst() {
  submit(fixtures[(__VU - 1) % fixtures.length]);
}
export default function workload() {
  const user = fixtures[(__VU - 1) % fixtures.length];
  const other = fixtures[__VU % fixtures.length];
  const choice = Math.floor(Math.random() * 10);
  if (choice < 4)
    observe(
      http.get(`${base}/api/v1/analyses?limit=10`, {
        headers: headers(user),
        tags: { operation: 'history' }
      })
    );
  else if (choice < 6)
    observe(
      http.get(`${base}/api/v1/analyses/${user.analysisId}`, {
        headers: headers(user),
        tags: { operation: 'analysis' }
      })
    );
  else if (choice === 6)
    observe(
      http.get(`${base}/api/v1/analyses/${user.analysisId}/report/pdf`, {
        headers: headers(user),
        responseType: 'binary',
        tags: { operation: 'report' }
      }),
      'report'
    );
  else if (choice === 7)
    observe(
      http.post(
        `${base}/api/v1/resumes/extract`,
        { file: http.file(pdf, 'synthetic.pdf', 'application/pdf') },
        { headers: headers(user), tags: { operation: 'upload' } }
      ),
      'upload'
    );
  else if (choice === 8) submit(user);
  else if (fixtures.length > 1) {
    const response = http.get(`${base}/api/v1/analyses/${other.analysisId}`, {
      headers: headers(user),
      tags: { operation: 'ownership' }
    });
    const ok = check(response, { 'other user is denied': (r) => r.status === 404 });
    if (!ok) ownershipFailures.add(1);
  }
  sleep(1 + Math.random() * 2);
}
