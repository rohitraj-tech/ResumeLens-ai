import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { Analysis, AIExecution, AIQuota } from '../src/modules/analysis/analysis.models.js';
import { Resume, JobDescription } from '../src/modules/documents/document.models.js';
import { runAnalysis } from '../src/modules/analysis/analysis.service.js';

const uri = process.env.TEST_MONGODB_URI;
describe.skipIf(!uri)('background analysis idempotency with MongoDB', () => {
  const owner = new mongoose.Types.ObjectId();
  beforeAll(async () => {
    await mongoose.connect(uri);
    await Analysis.init();
  });
  afterAll(async () => {
    await Promise.all([
      Analysis.deleteMany({ owner }),
      AIExecution.deleteMany({ owner }),
      Resume.deleteMany({ owner }),
      JobDescription.deleteMany({ owner }),
      AIQuota.deleteMany({ _id: { $regex: `:user:${owner}:` } })
    ]);
    await mongoose.disconnect();
  });
  it('persists only one analysis for concurrent deliveries of one job', async () => {
    const resume = await Resume.create({
      owner,
      name: 'Synthetic',
      contentHash: randomUUID(),
      text: 'SKILLS\nReact',
      sections: ['skills']
    });
    const job = await JobDescription.create({
      owner,
      title: 'Engineer',
      company: 'Example',
      description: 'Required React',
      preferredSkills: []
    });
    const backgroundJobId = randomUUID();
    const config = {
      AI_PROVIDER: 'mock',
      AI_STRATEGY: 'grouped',
      AI_MAX_OUTPUT_BYTES: 65536,
      AI_MAX_OUTPUT_TOKENS: 1024,
      AI_TIMEOUT_MS: 10000,
      AI_DAILY_REQUEST_CAP: 100,
      AI_DAILY_TOKEN_CAP: 100000,
      AI_USER_DAILY_REQUEST_CAP: 100,
      AI_USER_DAILY_TOKEN_CAP: 100000
    };
    const input = { owner, resumeId: resume._id, jobId: job._id, backgroundJobId, config };
    const results = await Promise.all([runAnalysis(input), runAnalysis(input)]);
    expect(String(results[0]._id)).toBe(String(results[1]._id));
    expect(await Analysis.countDocuments({ owner, backgroundJobId })).toBe(1);
    expect(String((await runAnalysis(input))._id)).toBe(String(results[0]._id));
  });
});
