import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { createHash, randomUUID } from 'node:crypto';
import {
  AdmissionLedger,
  reserveDurableAdmission,
  releaseDurableAdmission,
  listDurableAdmissions
} from '../src/integrations/queue/durable-admission.js';
import { reconcileAdmissions } from '../src/integrations/queue/outbox-reconciliation.js';
import { AnalysisJob } from '../src/modules/analysis/job.models.js';
import { processAnalysisJob } from '../src/integrations/queue/analysis-processor.js';
import { Analysis, AIExecution } from '../src/modules/analysis/analysis.models.js';
import { Resume, JobDescription } from '../src/modules/documents/document.models.js';

const uri = process.env.TEST_MONGODB_URI;
describe.skipIf(!uri)('durable admission ledger with disposable MongoDB', () => {
  const createdJobIds = [];
  const owners = [];
  beforeAll(async () => {
    await mongoose.connect(uri);
  });
  afterAll(async () => {
    await AdmissionLedger.deleteOne({ _id: 'analysis-admission-v1' });
    await AnalysisJob.deleteMany({ _id: { $in: createdJobIds } });
    await Promise.all([
      Analysis.deleteMany({ owner: { $in: owners } }),
      AIExecution.deleteMany({ owner: { $in: owners } }),
      Resume.deleteMany({ owner: { $in: owners } }),
      JobDescription.deleteMany({ owner: { $in: owners } })
    ]);
    await mongoose.disconnect();
  });
  beforeEach(async () => {
    await AdmissionLedger.deleteOne({ _id: 'analysis-admission-v1' });
  });
  it('atomically limits parallel requests, coalesces per owner and persists records', async () => {
    const entry = (owner, fingerprint = randomUUID()) => ({
      jobId: randomUUID(),
      owner,
      fingerprint,
      resumeId: 'synthetic-resume',
      jobDescriptionId: 'synthetic-job',
      resumeHash: 'resume-hash',
      jobHash: 'job-hash',
      consent: false,
      strategy: 'grouped',
      acceptedAt: new Date()
    });
    const requests = Array.from({ length: 8 }, () => entry('user-a'));
    const reservations = await Promise.all(
      requests.map((item) => reserveDurableAdmission({ entry: item, userLimit: 2, globalLimit: 3 }))
    );
    expect(reservations.filter((item) => item.status === 'reserved')).toHaveLength(2);
    expect(await listDurableAdmissions()).toHaveLength(2);
    const accepted = (await listDurableAdmissions())[0];
    expect(
      await reserveDurableAdmission({
        entry: entry('user-a', accepted.fingerprint),
        userLimit: 2,
        globalLimit: 3
      })
    ).toEqual({ status: 'duplicate', jobId: accepted.jobId });
    const other = entry('user-b', accepted.fingerprint);
    expect(
      (await reserveDurableAdmission({ entry: other, userLimit: 2, globalLimit: 3 })).status
    ).toBe('reserved');
    expect(
      (await reserveDurableAdmission({ entry: entry('user-c'), userLimit: 2, globalLimit: 3 }))
        .status
    ).toBe('global_limit');
    expect(await releaseDurableAdmission({ ...accepted, owner: 'wrong-user' })).toBe(false);
    expect(await releaseDurableAdmission(accepted)).toBe(true);
    expect(await releaseDurableAdmission(accepted)).toBe(false);
    expect(await listDurableAdmissions()).toHaveLength(2);
  });
  it('keeps an accepted entry through queue outages and releases only a terminal job', async () => {
    const entry = {
      jobId: randomUUID(),
      owner: String(new mongoose.Types.ObjectId()),
      fingerprint: randomUUID(),
      resumeId: String(new mongoose.Types.ObjectId()),
      jobDescriptionId: String(new mongoose.Types.ObjectId()),
      resumeHash: 'resume-hash',
      jobHash: 'job-hash',
      consent: false,
      strategy: 'grouped',
      acceptedAt: new Date()
    };
    createdJobIds.push(entry.jobId);
    expect((await reserveDurableAdmission({ entry, userLimit: 2, globalLimit: 3 })).status).toBe(
      'reserved'
    );
    const unavailable = {
      getJob: async () => {
        throw new Error('offline');
      }
    };
    expect((await reconcileAdmissions({ queue: unavailable })).deferred).toBe(1);
    expect(await listDurableAdmissions()).toHaveLength(1);
    const queued = new Map();
    const queue = {
      getJob: async (id) => queued.get(id),
      add: async (_name, _data, options) => {
        queued.set(options.jobId, { getState: async () => 'waiting' });
      }
    };
    expect((await reconcileAdmissions({ queue })).enqueued).toBe(1);
    expect((await reconcileAdmissions({ queue })).alreadyPresent).toBe(1);
    expect((await AnalysisJob.findById(entry.jobId)).status).toBe('queued');
    await AnalysisJob.updateOne({ _id: entry.jobId }, { $set: { status: 'completed' } });
    expect((await reconcileAdmissions({ queue })).released).toBe(1);
    expect(await listDurableAdmissions()).toHaveLength(0);
  });
  it('processes a saved mock analysis, persists completion and releases admission', async () => {
    await Analysis.init();
    const owner = new mongoose.Types.ObjectId();
    owners.push(owner);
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
      jobId: randomUUID(),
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
    createdJobIds.push(entry.jobId);
    await reserveDurableAdmission({ entry, userLimit: 2, globalLimit: 3 });
    const queue = { getJob: async () => null, add: async () => {} };
    await reconcileAdmissions({ queue });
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
    expect(
      await processAnalysisJob({ jobId: entry.jobId, attemptsMade: 0, maxAttempts: 3, config })
    ).toEqual({ status: 'completed' });
    const stored = await AnalysisJob.findById(entry.jobId).lean();
    expect(stored.status).toBe('completed');
    expect(await Analysis.countDocuments({ owner, backgroundJobId: entry.jobId })).toBe(1);
    expect(await listDurableAdmissions()).toHaveLength(0);
    expect(
      await processAnalysisJob({ jobId: entry.jobId, attemptsMade: 1, maxAttempts: 3, config })
    ).toEqual({ status: 'completed' });
  });
  it('retains a transient failure for retry and releases after a terminal failure', async () => {
    const entry = {
      jobId: randomUUID(),
      owner: String(new mongoose.Types.ObjectId()),
      fingerprint: randomUUID(),
      resumeId: String(new mongoose.Types.ObjectId()),
      jobDescriptionId: String(new mongoose.Types.ObjectId()),
      resumeHash: 'resume-hash',
      jobHash: 'job-hash',
      consent: false,
      strategy: 'grouped',
      acceptedAt: new Date()
    };
    createdJobIds.push(entry.jobId);
    await reserveDurableAdmission({ entry, userLimit: 2, globalLimit: 3 });
    await reconcileAdmissions({ queue: { getJob: async () => null, add: async () => {} } });
    const run = async () => {
      const error = new Error('synthetic timeout');
      error.code = 'AI_TIMEOUT';
      throw error;
    };
    await expect(
      processAnalysisJob({ jobId: entry.jobId, attemptsMade: 0, maxAttempts: 2, config: {}, run })
    ).rejects.toMatchObject({ code: 'AI_TIMEOUT' });
    expect((await AnalysisJob.findById(entry.jobId)).status).toBe('queued');
    expect(await listDurableAdmissions()).toHaveLength(1);
    expect(
      await processAnalysisJob({
        jobId: entry.jobId,
        attemptsMade: 1,
        maxAttempts: 2,
        config: {},
        run
      })
    ).toEqual({ status: 'failed' });
    expect((await AnalysisJob.findById(entry.jobId)).errorCode).toBe('AI_TIMEOUT');
    expect(await listDurableAdmissions()).toHaveLength(0);
  });
  it('recovers a finished Redis record with nonterminal MongoDB state and enforces retry limit', async () => {
    const entry = {
      jobId: randomUUID(),
      owner: String(new mongoose.Types.ObjectId()),
      fingerprint: randomUUID(),
      resumeId: String(new mongoose.Types.ObjectId()),
      jobDescriptionId: String(new mongoose.Types.ObjectId()),
      resumeHash: 'resume-hash',
      jobHash: 'job-hash',
      consent: false,
      strategy: 'grouped',
      acceptedAt: new Date()
    };
    createdJobIds.push(entry.jobId);
    await reserveDurableAdmission({ entry, userLimit: 2, globalLimit: 3 });
    let item = {
      getState: async () => 'failed',
      remove: async () => {
        item = null;
      }
    };
    const queue = {
      getJob: async () => item,
      add: async () => {
        item = {
          getState: async () => 'waiting',
          remove: async () => {
            item = null;
          }
        };
      }
    };
    expect((await reconcileAdmissions({ queue, retries: 2 })).enqueued).toBe(1);
    expect((await AnalysisJob.findById(entry.jobId)).status).toBe('queued');
    await AnalysisJob.updateOne({ _id: entry.jobId }, { $set: { status: 'running', attempts: 3 } });
    item = { getState: async () => 'failed' };
    expect((await reconcileAdmissions({ queue, retries: 2 })).released).toBe(1);
    expect((await AnalysisJob.findById(entry.jobId)).errorCode).toBe('AI_RETRY_EXHAUSTED');
    expect(await listDurableAdmissions()).toHaveLength(0);
  });
  it('fails safely if the saved job description changed after acceptance', async () => {
    const owner = new mongoose.Types.ObjectId();
    owners.push(owner);
    const hash = (text) => createHash('sha256').update(text).digest('hex');
    const resume = await Resume.create({
      owner,
      name: 'Synthetic',
      text: 'React',
      contentHash: hash('React')
    });
    const job = await JobDescription.create({
      owner,
      title: 'Engineer',
      company: 'Example',
      description: 'Required Python'
    });
    const entry = {
      jobId: randomUUID(),
      owner: String(owner),
      fingerprint: randomUUID(),
      resumeId: String(resume._id),
      jobDescriptionId: String(job._id),
      resumeHash: hash('React'),
      jobHash: hash('Required React'),
      consent: false,
      strategy: 'grouped',
      acceptedAt: new Date()
    };
    createdJobIds.push(entry.jobId);
    await reserveDurableAdmission({ entry, userLimit: 2, globalLimit: 3 });
    await reconcileAdmissions({ queue: { getJob: async () => null, add: async () => {} } });
    const config = { AI_PROVIDER: 'mock' };
    expect(
      await processAnalysisJob({ jobId: entry.jobId, attemptsMade: 0, maxAttempts: 3, config })
    ).toEqual({ status: 'failed' });
    expect((await AnalysisJob.findById(entry.jobId)).errorCode).toBe('INPUT_CHANGED');
    expect(await Analysis.countDocuments({ owner, backgroundJobId: entry.jobId })).toBe(0);
  });
});
