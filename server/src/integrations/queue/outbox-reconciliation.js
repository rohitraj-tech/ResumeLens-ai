import { AnalysisJob } from '../../modules/analysis/job.models.js';
import { Analysis } from '../../modules/analysis/analysis.models.js';
import { listDurableAdmissions, releaseDurableAdmission } from './durable-admission.js';

// The ledger remains the durable source until terminal job state is persisted.
export async function reconcileAdmissions({ queue, ledger, jobs = AnalysisJob, retries = 2 }) {
  const pending = await listDurableAdmissions({ ledger });
  const result = { examined: 0, enqueued: 0, alreadyPresent: 0, released: 0, deferred: 0 };
  for (const entry of pending) {
    result.examined++;
    try {
      let job = await jobs.findById(entry.jobId).lean();
      if (!job) {
        try {
          await jobs.create({
            _id: entry.jobId,
            owner: entry.owner,
            resumeId: entry.resumeId,
            ...(entry.resumeVersionId ? { resumeVersionId: entry.resumeVersionId } : {}),
            jobDescriptionId: entry.jobDescriptionId,
            fingerprint: entry.fingerprint,
            resumeHash: entry.resumeHash,
            jobHash: entry.jobHash,
            consent: entry.consent,
            strategy: entry.strategy,
            acceptedAt: entry.acceptedAt,
            status: 'initializing'
          });
        } catch (error) {
          if (error?.code !== 11000) throw error;
        }
        job = await jobs.findById(entry.jobId).lean();
      }
      if (
        !job ||
        String(job.owner) !== entry.owner ||
        job.fingerprint !== entry.fingerprint ||
        String(job.resumeId) !== entry.resumeId ||
        String(job.resumeVersionId || '') !== String(entry.resumeVersionId || '') ||
        String(job.jobDescriptionId) !== entry.jobDescriptionId ||
        job.resumeHash !== entry.resumeHash ||
        job.jobHash !== entry.jobHash ||
        job.strategy !== entry.strategy ||
        job.consent !== entry.consent
      ) {
        result.deferred++;
        continue;
      }
      if (['completed', 'failed', 'cancelled'].includes(job.status)) {
        if (await releaseDurableAdmission({ ...entry, ledger })) result.released++;
        continue;
      }
      const queued = await queue.getJob(entry.jobId);
      if (queued) {
        const state = await queued.getState();
        if (state === 'unknown') {
          result.deferred++;
          continue;
        }
        if (['completed', 'failed'].includes(state)) {
          const analysis = await Analysis.findOne({
            owner: entry.owner,
            backgroundJobId: entry.jobId
          })
            .select('_id')
            .lean();
          if (analysis || job.cancelRequested || job.attempts >= retries + 1) {
            const update = analysis
              ? { status: 'completed', analysisId: analysis._id }
              : job.cancelRequested
                ? { status: 'cancelled' }
                : { status: 'failed', errorCode: 'AI_RETRY_EXHAUSTED' };
            const terminal = await jobs.updateOne(
              {
                _id: entry.jobId,
                owner: entry.owner,
                status: { $in: ['initializing', 'queued', 'running', 'validating'] },
                ...(!analysis
                  ? { cancelRequested: job.cancelRequested ? true : { $ne: true } }
                  : {})
              },
              { $set: update, $unset: { executionToken: '' } }
            );
            if (terminal.modifiedCount && (await releaseDurableAdmission({ ...entry, ledger })))
              result.released++;
            else result.deferred++;
            continue;
          }
          await queued.remove();
          const reset = await jobs.updateOne(
            {
              _id: entry.jobId,
              owner: entry.owner,
              status: { $in: ['initializing', 'queued', 'running', 'validating'] },
              cancelRequested: { $ne: true }
            },
            { $set: { status: 'queued' }, $unset: { executionToken: '' } }
          );
          if (!reset.matchedCount) {
            result.deferred++;
            continue;
          }
          await queue.add(
            'analysis',
            { jobId: entry.jobId },
            {
              jobId: entry.jobId,
              attempts: retries + 1,
              backoff: { type: 'exponential', delay: 1000 },
              removeOnComplete: { age: 86400, count: 1000 },
              removeOnFail: { age: 86400, count: 1000 }
            }
          );
          result.enqueued++;
          continue;
        }
        result.alreadyPresent++;
      } else {
        await queue.add(
          'analysis',
          { jobId: entry.jobId },
          {
            jobId: entry.jobId,
            attempts: retries + 1,
            backoff: { type: 'exponential', delay: 1000 },
            removeOnComplete: { age: 86400, count: 1000 },
            removeOnFail: { age: 86400, count: 1000 }
          }
        );
        result.enqueued++;
      }
      await jobs.updateOne(
        { _id: entry.jobId, owner: entry.owner, status: 'initializing' },
        { $set: { status: 'queued' } }
      );
    } catch {
      // Keep the outbox entry for the next reconciliation pass.
      result.deferred++;
    }
  }
  return result;
}
