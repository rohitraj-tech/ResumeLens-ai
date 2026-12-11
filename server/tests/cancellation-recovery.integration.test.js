import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { Analysis } from '../src/modules/analysis/analysis.models.js';
import { AnalysisJob } from '../src/modules/analysis/job.models.js';
import { processAnalysisJob } from '../src/integrations/queue/analysis-processor.js';

const uri = process.env.TEST_MONGODB_URI;
describe.skipIf(!uri)('cancellation recovery with disposable MongoDB', () => {
  const owner = new mongoose.Types.ObjectId();
  const ids = [];
  beforeAll(async () => {
    await mongoose.connect(uri);
  });
  afterAll(async () => {
    await Analysis.deleteMany({ owner });
    await AnalysisJob.deleteMany({ _id: { $in: ids }, owner });
    await mongoose.disconnect();
  });
  async function createJob() {
    const id = randomUUID();
    ids.push(id);
    const resumeId = new mongoose.Types.ObjectId();
    const jobDescriptionId = new mongoose.Types.ObjectId();
    await AnalysisJob.create({
      _id: id,
      owner,
      resumeId,
      jobDescriptionId,
      fingerprint: randomUUID(),
      resumeHash: 'synthetic-resume-hash',
      jobHash: 'synthetic-job-hash',
      status: 'running',
      cancelRequested: true,
      strategy: 'grouped'
    });
    return { id, resumeId, jobDescriptionId };
  }
  it('settles an earlier cancellation without another provider request', async () => {
    const { id } = await createJob();
    const run = vi.fn();
    const release = vi.fn();
    await expect(
      processAnalysisJob({ jobId: id, attemptsMade: 1, maxAttempts: 3, config: {}, run, release })
    ).resolves.toEqual({ status: 'cancelled' });
    expect(run).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledOnce();
    expect((await AnalysisJob.findById(id).lean()).status).toBe('cancelled');
  });
  it('keeps a result already saved by a previous worker attempt', async () => {
    const { id, resumeId, jobDescriptionId } = await createJob();
    const saved = await Analysis.create({
      owner,
      resumeId,
      jobId: jobDescriptionId,
      backgroundJobId: id,
      resumeHash: 'synthetic-resume-hash',
      result: {}
    });
    const run = vi.fn();
    const release = vi.fn();
    await expect(
      processAnalysisJob({ jobId: id, attemptsMade: 1, maxAttempts: 3, config: {}, run, release })
    ).resolves.toEqual({ status: 'completed' });
    const job = await AnalysisJob.findById(id).lean();
    expect(String(job.analysisId)).toBe(String(saved._id));
    expect(run).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledOnce();
  });
});
