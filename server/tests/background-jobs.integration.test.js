import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import Redis from 'ioredis';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { reconcileAdmissions } from '../src/integrations/queue/outbox-reconciliation.js';
import { processAnalysisJob } from '../src/integrations/queue/analysis-processor.js';
import { AdmissionLedger } from '../src/integrations/queue/durable-admission.js';
import { User, Session } from '../src/modules/auth/auth.models.js';
import { Resume, ResumeVersion, JobDescription } from '../src/modules/documents/document.models.js';
import { Analysis, AIExecution } from '../src/modules/analysis/analysis.models.js';
import { AnalysisJob } from '../src/modules/analysis/job.models.js';
import { runAnalysis } from '../src/modules/analysis/analysis.service.js';

const mongoUri = process.env.TEST_MONGODB_URI;
const redisUri = process.env.TEST_QUEUE_REDIS_URL;
describe.skipIf(!mongoUri || !redisUri)(
  'background submission with disposable infrastructure',
  () => {
    const owners = [],
      ids = [];
    const origin = 'http://127.0.0.1:5173';
    const queueName = `resumelens-api-test-${randomUUID()}`;
    let config, app, connection, workerConnection, queue, worker, events;
    beforeAll(async () => {
      await mongoose.connect(mongoUri);
      await Analysis.init();
      config = loadConfig({
        NODE_ENV: 'test',
        MONGODB_URI: mongoUri,
        JWT_SECRET: 'synthetic-test-secret-at-least-32-characters',
        CORS_ORIGIN: origin,
        LOG_LEVEL: 'silent',
        AI_PROVIDER: 'mock',
        AI_DAILY_REQUEST_CAP: '10000',
        AI_USER_DAILY_REQUEST_CAP: '10000',
        QUEUE_REDIS_URL: redisUri
      });
      app = createApp({ config });
      connection = new Redis(redisUri, { maxRetriesPerRequest: null });
      workerConnection = new Redis(redisUri, { maxRetriesPerRequest: null });
      queue = new Queue(queueName, { connection });
      events = new QueueEvents(queueName, { connection });
      await Promise.all([queue.waitUntilReady(), events.waitUntilReady()]);
    });
    afterAll(async () => {
      if (app) await app.locals.closeResources();
      if (worker) await worker.close();
      if (events) await events.close();
      if (queue) {
        await queue.obliterate({ force: true });
        await queue.close();
      }
      if (connection) await connection.quit();
      if (workerConnection) await workerConnection.quit();
      await Promise.all([
        AdmissionLedger.deleteOne({ _id: 'analysis-admission-v1' }),
        AnalysisJob.deleteMany({ _id: { $in: ids } }),
        User.deleteMany({ _id: { $in: owners } }),
        Session.deleteMany({ userId: { $in: owners } }),
        Resume.deleteMany({ owner: { $in: owners } }),
        ResumeVersion.deleteMany({ owner: { $in: owners } }),
        JobDescription.deleteMany({ owner: { $in: owners } }),
        Analysis.deleteMany({ owner: { $in: owners } }),
        AIExecution.deleteMany({ owner: { $in: owners } })
      ]);
      await mongoose.disconnect();
    });
    it('accepts once, coalesces, isolates users and processes via a worker', async () => {
      async function createUser() {
        const agent = request.agent(app);
        const response = await agent
          .post('/api/v1/auth/register')
          .set('Origin', origin)
          .set('X-CSRF-Protection', '1')
          .send({
            name: 'Synthetic',
            email: `${randomUUID()}@example.test`,
            password: 'synthetic-password-123'
          });
        expect(response.status).toBe(201);
        owners.push(response.body.user.id);
        return agent;
      }
      const agent = await createUser();
      const other = await createUser();
      const resume = await agent
        .post('/api/v1/resumes')
        .set('Origin', origin)
        .set('X-CSRF-Protection', '1')
        .send({ name: 'Synthetic', text: 'SKILLS\nReact' });
      const job = await agent
        .post('/api/v1/jobs')
        .set('Origin', origin)
        .set('X-CSRF-Protection', '1')
        .send({
          title: 'Engineer',
          company: 'Example',
          description: 'Required React',
          preferredSkills: []
        });
      expect(resume.status).toBe(201);
      expect(job.status).toBe(201);
      const body = { resumeId: resume.body.resume._id, jobId: job.body.job._id };
      const submit = () =>
        agent
          .post('/api/v1/analysis-jobs')
          .set('Origin', origin)
          .set('X-CSRF-Protection', '1')
          .send(body);
      const first = await submit();
      expect(first.status).toBe(202);
      ids.push(first.body.jobId);
      const second = await submit();
      expect(second.status).toBe(202);
      expect(second.body).toMatchObject({ jobId: first.body.jobId, coalesced: true });
      expect((await other.get(`/api/v1/analysis-jobs/${first.body.jobId}`)).status).toBe(404);
      expect((await agent.get(`/api/v1/analysis-jobs/${first.body.jobId}`)).body.job.status).toBe(
        'initializing'
      );
      const cancel = (who) =>
        who
          .post(`/api/v1/analysis-jobs/${first.body.jobId}/cancel`)
          .set('Origin', origin)
          .set('X-CSRF-Protection', '1')
          .send({});
      expect((await cancel(other)).status).toBe(404);
      expect((await cancel(agent)).body.job.status).toBe('cancelled');
      expect((await agent.get(`/api/v1/analysis-jobs/${first.body.jobId}`)).body.job.status).toBe(
        'cancelled'
      );
      const replacement = await submit();
      expect(replacement.status).toBe(202);
      expect(replacement.body.jobId).not.toBe(first.body.jobId);
      ids.push(replacement.body.jobId);
      worker = new Worker(
        queueName,
        (jobItem) =>
          processAnalysisJob({
            jobId: jobItem.data.jobId,
            attemptsMade: jobItem.attemptsMade,
            maxAttempts: jobItem.opts.attempts || 1,
            config
          }),
        { connection: workerConnection }
      );
      await worker.waitUntilReady();
      expect((await reconcileAdmissions({ queue })).enqueued).toBe(1);
      await (await queue.getJob(replacement.body.jobId)).waitUntilFinished(events, 15000);
      const status = await agent.get(`/api/v1/analysis-jobs/${replacement.body.jobId}`);
      expect(status.body.job.status).toBe('completed');
      expect(status.body.job.analysisId).toBeTruthy();
      expect((await agent.get(`/api/v1/analyses/${status.body.job.analysisId}`)).status).toBe(200);
    }, 30000);

    it('requests running cancellation, prevents validation and preserves ownership', async () => {
      if (worker) await worker.close();
      const agent = request.agent(app);
      const other = request.agent(app);
      for (const candidate of [agent, other]) {
        const response = await candidate
          .post('/api/v1/auth/register')
          .set('Origin', origin)
          .set('X-CSRF-Protection', '1')
          .send({
            name: 'Synthetic',
            email: `${randomUUID()}@example.test`,
            password: 'synthetic-password-123'
          });
        expect(response.status).toBe(201);
        owners.push(response.body.user.id);
      }
      const resume = await agent
        .post('/api/v1/resumes')
        .set('Origin', origin)
        .set('X-CSRF-Protection', '1')
        .send({ name: 'Synthetic cancellation', text: 'SKILLS\nReact' });
      const job = await agent
        .post('/api/v1/jobs')
        .set('Origin', origin)
        .set('X-CSRF-Protection', '1')
        .send({
          title: 'Engineer',
          company: 'Example',
          description: 'Required React',
          preferredSkills: []
        });
      expect(resume.status).toBe(201);
      expect(job.status).toBe(201);
      const submission = await agent
        .post('/api/v1/analysis-jobs')
        .set('Origin', origin)
        .set('X-CSRF-Protection', '1')
        .send({ resumeId: resume.body.resume._id, jobId: job.body.job._id });
      expect(submission.status).toBe(202);
      const jobId = submission.body.jobId;
      ids.push(jobId);
      let started;
      const running = new Promise((resolve) => {
        started = resolve;
      });
      let resumeWorker;
      const gate = new Promise((resolve) => {
        resumeWorker = resolve;
      });
      worker = new Worker(
        queueName,
        (jobItem) =>
          processAnalysisJob({
            jobId: jobItem.data.jobId,
            attemptsMade: jobItem.attemptsMade,
            maxAttempts: jobItem.opts.attempts || 1,
            config,
            run: async (options) => {
              started();
              await gate;
              return runAnalysis(options);
            }
          }),
        { connection: workerConnection }
      );
      try {
        await worker.waitUntilReady();
        expect((await reconcileAdmissions({ queue })).enqueued).toBe(1);
        await running;
        const cancel = (who) =>
          who
            .post(`/api/v1/analysis-jobs/${jobId}/cancel`)
            .set('Origin', origin)
            .set('X-CSRF-Protection', '1')
            .send({});
        expect((await cancel(other)).status).toBe(404);
        const requested = await cancel(agent);
        expect(requested.status).toBe(200);
        expect(requested.body.job).toMatchObject({ status: 'running', cancelRequested: true });
        expect((await agent.get(`/api/v1/analysis-jobs/${jobId}`)).body.job.cancelRequested).toBe(
          true
        );
        const queued = await queue.getJob(jobId);
        resumeWorker();
        await queued.waitUntilFinished(events, 15000);
        expect((await agent.get(`/api/v1/analysis-jobs/${jobId}`)).body.job.status).toBe(
          'cancelled'
        );
        expect(await Analysis.countDocuments({ backgroundJobId: jobId })).toBe(0);
        expect(
          await AIExecution.countDocuments({
            resumeId: resume.body.resume._id,
            status: 'cancelled',
            errorCode: 'JOB_CANCELLED'
          })
        ).toBe(1);
        expect(
          (await AdmissionLedger.findById('analysis-admission-v1').lean())?.pending || []
        ).toHaveLength(0);
      } finally {
        resumeWorker();
      }
    }, 30000);

    it('rejects cancellation after validation has started and keeps the completed result', async () => {
      if (worker) await worker.close();
      const agent = request.agent(app);
      const registration = await agent
        .post('/api/v1/auth/register')
        .set('Origin', origin)
        .set('X-CSRF-Protection', '1')
        .send({
          name: 'Synthetic',
          email: `${randomUUID()}@example.test`,
          password: 'synthetic-password-123'
        });
      expect(registration.status).toBe(201);
      owners.push(registration.body.user.id);
      const resume = await agent
        .post('/api/v1/resumes')
        .set('Origin', origin)
        .set('X-CSRF-Protection', '1')
        .send({ name: 'Synthetic validation race', text: 'SKILLS\nReact' });
      const job = await agent
        .post('/api/v1/jobs')
        .set('Origin', origin)
        .set('X-CSRF-Protection', '1')
        .send({
          title: 'Engineer',
          company: 'Example',
          description: 'Required React',
          preferredSkills: []
        });
      const submission = await agent
        .post('/api/v1/analysis-jobs')
        .set('Origin', origin)
        .set('X-CSRF-Protection', '1')
        .send({ resumeId: resume.body.resume._id, jobId: job.body.job._id });
      expect(submission.status).toBe(202);
      const jobId = submission.body.jobId;
      ids.push(jobId);
      let started;
      const validating = new Promise((resolve) => {
        started = resolve;
      });
      let resumeWorker;
      const gate = new Promise((resolve) => {
        resumeWorker = resolve;
      });
      worker = new Worker(
        queueName,
        (jobItem) =>
          processAnalysisJob({
            jobId: jobItem.data.jobId,
            attemptsMade: jobItem.attemptsMade,
            maxAttempts: jobItem.opts.attempts || 1,
            config,
            run: async (options) => {
              await options.onValidating();
              started();
              await gate;
              return runAnalysis(options);
            }
          }),
        { connection: workerConnection }
      );
      try {
        await worker.waitUntilReady();
        expect((await reconcileAdmissions({ queue })).enqueued).toBe(1);
        await validating;
        const cancellation = await agent
          .post(`/api/v1/analysis-jobs/${jobId}/cancel`)
          .set('Origin', origin)
          .set('X-CSRF-Protection', '1')
          .send({});
        expect(cancellation.status).toBe(409);
        const queued = await queue.getJob(jobId);
        resumeWorker();
        await queued.waitUntilFinished(events, 15000);
        expect((await agent.get(`/api/v1/analysis-jobs/${jobId}`)).body.job.status).toBe(
          'completed'
        );
        expect(await Analysis.countDocuments({ backgroundJobId: jobId })).toBe(1);
      } finally {
        resumeWorker();
      }
    }, 30000);
  }
);
