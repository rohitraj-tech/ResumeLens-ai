import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import Redis from 'ioredis';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { createHash, randomUUID } from 'node:crypto';
import {
  AdmissionLedger,
  listDurableAdmissions,
  reserveDurableAdmission
} from '../src/integrations/queue/durable-admission.js';
import { reconcileAdmissions } from '../src/integrations/queue/outbox-reconciliation.js';
import { processAnalysisJob } from '../src/integrations/queue/analysis-processor.js';
import { AnalysisJob } from '../src/modules/analysis/job.models.js';
import { Analysis, AIExecution } from '../src/modules/analysis/analysis.models.js';
import { Resume, JobDescription } from '../src/modules/documents/document.models.js';

const mongoUri = process.env.TEST_MONGODB_URI;
const redisUri = process.env.TEST_QUEUE_REDIS_URL;
describe.skipIf(!mongoUri || !redisUri)('staged worker with disposable MongoDB and Redis', () => {
  const owner = new mongoose.Types.ObjectId();
  const jobId = randomUUID();
  const queueName = `resumelens-worker-test-${randomUUID()}`;
  const config = {
    AI_PROVIDER: 'mock',
    AI_MAX_OUTPUT_BYTES: 65536,
    AI_MAX_OUTPUT_TOKENS: 1024,
    AI_TIMEOUT_MS: 10000,
    AI_DAILY_REQUEST_CAP: 100,
    AI_DAILY_TOKEN_CAP: 100000,
    AI_USER_DAILY_REQUEST_CAP: 100,
    AI_USER_DAILY_TOKEN_CAP: 100000
  };
  let connection, workerConnection, queue, worker, events;
  beforeAll(async () => {
    await mongoose.connect(mongoUri);
    await Analysis.init();
    connection = new Redis(redisUri, { maxRetriesPerRequest: null });
    workerConnection = new Redis(redisUri, { maxRetriesPerRequest: null });
    queue = new Queue(queueName, { connection });
    events = new QueueEvents(queueName, { connection });
    worker = new Worker(
      queueName,
      (job) =>
        processAnalysisJob({
          jobId: job.data.jobId,
          attemptsMade: job.attemptsMade,
          maxAttempts: job.opts.attempts || 1,
          config
        }),
      { connection: workerConnection, concurrency: 2 }
    );
    await Promise.all([queue.waitUntilReady(), events.waitUntilReady(), worker.waitUntilReady()]);
  });
  afterAll(async () => {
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
      AnalysisJob.deleteOne({ _id: jobId, owner }),
      Analysis.deleteMany({ owner }),
      AIExecution.deleteMany({ owner }),
      Resume.deleteMany({ owner }),
      JobDescription.deleteMany({ owner })
    ]);
    await mongoose.disconnect();
  });
  it('processes an actual BullMQ job and stores a mock analysis', async () => {
    const resumeText = 'SKILLS\nReact';
    const jobText = 'Required React';
    const hash = (text) => createHash('sha256').update(text).digest('hex');
    const resume = await Resume.create({
      owner,
      name: 'Synthetic',
      text: resumeText,
      contentHash: hash(resumeText)
    });
    const job = await JobDescription.create({
      owner,
      title: 'Engineer',
      company: 'Example',
      description: jobText
    });
    const entry = {
      jobId,
      owner: String(owner),
      fingerprint: randomUUID(),
      resumeId: String(resume._id),
      jobDescriptionId: String(job._id),
      resumeHash: hash(resumeText),
      jobHash: hash(jobText),
      consent: false,
      strategy: 'grouped',
      acceptedAt: new Date()
    };
    expect((await reserveDurableAdmission({ entry, userLimit: 2, globalLimit: 3 })).status).toBe(
      'reserved'
    );
    expect((await reconcileAdmissions({ queue })).enqueued).toBe(1);
    const queued = await queue.getJob(jobId);
    expect(await queued.waitUntilFinished(events, 15000)).toEqual({ status: 'completed' });
    expect((await AnalysisJob.findById(jobId)).status).toBe('completed');
    expect(await Analysis.countDocuments({ owner, backgroundJobId: jobId })).toBe(1);
    expect(await listDurableAdmissions()).toHaveLength(0);
  }, 20000);
});
