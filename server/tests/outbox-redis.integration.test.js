import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import Redis from 'ioredis';
import { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import {
  AdmissionLedger,
  listDurableAdmissions,
  reserveDurableAdmission
} from '../src/integrations/queue/durable-admission.js';
import { reconcileAdmissions } from '../src/integrations/queue/outbox-reconciliation.js';
import { AnalysisJob } from '../src/modules/analysis/job.models.js';

const mongoUri = process.env.TEST_MONGODB_URI;
const redisUri = process.env.TEST_QUEUE_REDIS_URL;
describe.skipIf(!mongoUri || !redisUri)('outbox with disposable MongoDB and Redis', () => {
  const owner = String(new mongoose.Types.ObjectId());
  const jobId = randomUUID();
  let connection;
  let queue;
  beforeAll(async () => {
    await mongoose.connect(mongoUri);
    connection = new Redis(redisUri, { maxRetriesPerRequest: null });
    queue = new Queue(`resumelens-test-${randomUUID()}`, { connection });
    await queue.waitUntilReady();
  });
  afterAll(async () => {
    if (queue) {
      await queue.obliterate({ force: true });
      await queue.close();
    }
    if (connection) await connection.quit();
    await AdmissionLedger.deleteOne({ _id: 'analysis-admission-v1' });
    await AnalysisJob.deleteOne({ _id: jobId, owner });
    await mongoose.disconnect();
  });
  it('enqueues an outbox entry once and retains it until terminal state', async () => {
    const entry = {
      jobId,
      owner,
      fingerprint: randomUUID(),
      resumeId: String(new mongoose.Types.ObjectId()),
      jobDescriptionId: String(new mongoose.Types.ObjectId()),
      resumeHash: 'resume-hash',
      jobHash: 'job-hash',
      consent: false,
      strategy: 'grouped',
      acceptedAt: new Date()
    };
    expect((await reserveDurableAdmission({ entry, userLimit: 2, globalLimit: 3 })).status).toBe(
      'reserved'
    );
    expect((await reconcileAdmissions({ queue })).enqueued).toBe(1);
    expect((await reconcileAdmissions({ queue })).alreadyPresent).toBe(1);
    expect((await queue.getJob(jobId)).data).toEqual({ jobId });
    expect(await queue.getJobCounts('waiting')).toMatchObject({ waiting: 1 });
    expect(await listDurableAdmissions()).toHaveLength(1);
    await AnalysisJob.updateOne({ _id: jobId, owner }, { $set: { status: 'completed' } });
    expect((await reconcileAdmissions({ queue })).released).toBe(1);
  });
});
