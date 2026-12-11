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
describe.skipIf(!mongoUri || !redisUri)('stalled worker recovery with disposable services', () => {
  const owner = new mongoose.Types.ObjectId(),
    jobId = randomUUID();
  const queueName = `resumelens-recovery-test-${randomUUID()}`;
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
  let queue, events, first, second, connection, firstConnection, secondConnection;
  beforeAll(async () => {
    await mongoose.connect(mongoUri);
    await Analysis.init();
    connection = new Redis(redisUri, { maxRetriesPerRequest: null });
    firstConnection = new Redis(redisUri, { maxRetriesPerRequest: null });
    secondConnection = new Redis(redisUri, { maxRetriesPerRequest: null });
    queue = new Queue(queueName, { connection });
    events = new QueueEvents(queueName, { connection });
    await Promise.all([queue.waitUntilReady(), events.waitUntilReady()]);
  });
  afterAll(async () => {
    if (first) await first.close(true);
    if (second) await second.close(true);
    if (events) await events.close();
    if (queue) {
      await queue.obliterate({ force: true });
      await queue.close();
    }
    for (const redis of [connection, firstConnection, secondConnection])
      if (redis) await redis.quit();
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
  it('reclaims a stalled job after a worker is forcibly closed', async () => {
    const resumeText = 'SKILLS\nReact',
      jobText = 'Required React';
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
    await reserveDurableAdmission({ entry, userLimit: 2, globalLimit: 3 });
    let signalStarted;
    const started = new Promise((resolve) => {
      signalStarted = resolve;
    });
    first = new Worker(
      queueName,
      (item) =>
        processAnalysisJob({
          jobId: item.data.jobId,
          attemptsMade: item.attemptsMade,
          maxAttempts: item.opts.attempts || 1,
          config,
          run: async () => {
            signalStarted();
            return new Promise(() => {});
          }
        }),
      { connection: firstConnection, lockDuration: 3000, stalledInterval: 3000 }
    );
    await first.waitUntilReady();
    await reconcileAdmissions({ queue });
    await started;
    await first.close(true);
    first = null;
    second = new Worker(
      queueName,
      (item) =>
        processAnalysisJob({
          jobId: item.data.jobId,
          attemptsMade: item.attemptsMade,
          maxAttempts: item.opts.attempts || 1,
          config
        }),
      { connection: secondConnection, lockDuration: 3000, stalledInterval: 3000 }
    );
    await second.waitUntilReady();
    expect(await (await queue.getJob(jobId)).waitUntilFinished(events, 25000)).toEqual({
      status: 'completed'
    });
    expect((await AnalysisJob.findById(jobId)).status).toBe('completed');
    expect(await Analysis.countDocuments({ owner, backgroundJobId: jobId })).toBe(1);
    expect(await listDurableAdmissions()).toHaveLength(0);
  }, 35000);
});
