import { randomUUID } from 'node:crypto';
import { Analysis } from '../../modules/analysis/analysis.models.js';
import { AnalysisJob } from '../../modules/analysis/job.models.js';
import { getProvider, runAnalysis } from '../../modules/analysis/analysis.service.js';
import { buildJobFingerprint } from './job-fingerprint.js';
import { AppError } from '../../shared/errors/AppError.js';
import { releaseDurableAdmission } from './durable-admission.js';

const retryable = new Set(['AI_TIMEOUT', 'AI_PROVIDER_FAILED']);
const terminal = new Set(['completed', 'failed', 'cancelled']);

// The token fences job-state writes from a worker that lost its queue lock.
export async function processAnalysisJob({
  jobId,
  attemptsMade,
  maxAttempts,
  config,
  jobs = AnalysisJob,
  run = runAnalysis,
  release = releaseDurableAdmission
}) {
  const token = randomUUID();
  const job = await jobs
    .findOneAndUpdate(
      { _id: jobId, status: { $in: ['initializing', 'queued', 'running', 'validating'] } },
      { $set: { status: 'running', executionToken: token }, $inc: { attempts: 1 } },
      { returnDocument: 'after' }
    )
    .lean();
  if (!job) {
    const current = await jobs.findById(jobId).lean();
    if (current && terminal.has(current.status)) return { status: current.status };
    throw new Error('Analysis job record is unavailable.');
  }
  const owner = String(job.owner);
  const finish = async (state, fields = {}) => {
    const result = await jobs.updateOne(
      {
        _id: jobId,
        owner,
        executionToken: token,
        status: { $in: ['running', 'validating'] },
        ...(state === 'failed' ? { cancelRequested: { $ne: true } } : {})
      },
      { $set: { status: state, ...fields }, $unset: { executionToken: '' } }
    );
    if (!result.modifiedCount) return false;
    await release({ jobId, owner, fingerprint: job.fingerprint });
    return true;
  };
  const finishCancellation = async () => {
    const result = await jobs.updateOne(
      { _id: jobId, owner, executionToken: token, status: 'running', cancelRequested: true },
      { $set: { status: 'cancelled' }, $unset: { executionToken: '' } }
    );
    if (!result.modifiedCount) return false;
    await release({ jobId, owner, fingerprint: job.fingerprint });
    return true;
  };
  try {
    if (job.cancelRequested) {
      const existing = await Analysis.findOne({ owner, backgroundJobId: jobId })
        .select('_id')
        .lean();
      if (existing) {
        const updated = await finish('completed', { analysisId: existing._id });
        return { status: updated ? 'completed' : 'superseded' };
      }
      if (await finishCancellation()) return { status: 'cancelled' };
    }
    if (job.fingerprint.startsWith('resumelens:analysis:')) {
      const provider = getProvider(config);
      const actual = buildJobFingerprint({
        owner,
        resumeHash: job.resumeHash,
        jobHash: job.jobHash,
        resumeVersionId: job.resumeVersionId,
        provider,
        config: { ...config, AI_STRATEGY: job.strategy }
      });
      if (actual !== job.fingerprint)
        throw new AppError('Analysis settings changed after submission.', {
          statusCode: 409,
          code: 'CONFIG_CHANGED'
        });
    }
    const analysis = await run({
      owner,
      resumeId: job.resumeId,
      resumeVersionId: job.resumeVersionId,
      jobId: job.jobDescriptionId,
      consent: job.consent,
      backgroundJobId: jobId,
      expectedResumeHash: job.resumeHash,
      expectedJobHash: job.jobHash,
      queueWaitMs:
        job.acceptedAt && job.attempts === 1
          ? Math.max(0, Date.now() - new Date(job.acceptedAt).getTime())
          : undefined,
      onValidating: async () => {
        const result = await jobs.updateOne(
          {
            _id: jobId,
            owner,
            executionToken: token,
            status: { $in: ['running', 'validating'] },
            cancelRequested: { $ne: true }
          },
          { $set: { status: 'validating' } }
        );
        if (!result.matchedCount) {
          const pendingCancellation = await jobs
            .findOne({
              _id: jobId,
              owner,
              executionToken: token,
              status: 'running',
              cancelRequested: true
            })
            .lean();
          if (pendingCancellation)
            throw new AppError('Cancellation was requested.', {
              statusCode: 409,
              code: 'JOB_CANCELLED'
            });
          throw new AppError('The worker no longer owns this job.', {
            statusCode: 409,
            code: 'JOB_SUPERSEDED'
          });
        }
      },
      config: { ...config, AI_STRATEGY: job.strategy }
    });
    const updated = await finish('completed', { analysisId: analysis._id });
    return { status: updated ? 'completed' : 'superseded' };
  } catch (error) {
    // A process can fail after the analysis was committed but before the job was updated.
    const existing = await Analysis.findOne({ owner, backgroundJobId: jobId }).select('_id').lean();
    if (existing) {
      const updated = await finish('completed', { analysisId: existing._id });
      return { status: updated ? 'completed' : 'superseded' };
    }
    if (await finishCancellation()) return { status: 'cancelled' };
    const code =
      typeof error?.code === 'string' && /^[A-Z0-9_]{1,64}$/.test(error.code)
        ? error.code
        : 'ANALYSIS_FAILED';
    if (retryable.has(code) && attemptsMade + 1 < maxAttempts) {
      const result = await jobs.updateOne(
        {
          _id: jobId,
          owner,
          executionToken: token,
          status: { $in: ['running', 'validating'] },
          cancelRequested: { $ne: true }
        },
        { $set: { status: 'queued', errorCode: code }, $unset: { executionToken: '' } }
      );
      if (result.modifiedCount) throw error;
      if (await finishCancellation()) return { status: 'cancelled' };
      return { status: 'superseded' };
    }
    const updated = await finish('failed', { errorCode: code });
    if (!updated && (await finishCancellation())) return { status: 'cancelled' };
    return { status: updated ? 'failed' : 'superseded' };
  }
}
