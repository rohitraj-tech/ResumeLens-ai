import { createHash, randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { createAuthService } from '../auth/auth.service.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { Resume, ResumeVersion, JobDescription } from '../documents/document.models.js';
import { getProvider } from './analysis.service.js';
import { AnalysisJob } from './job.models.js';
import {
  reserveDurableAdmission,
  listDurableAdmissions,
  releaseDurableAdmission
} from '../../integrations/queue/durable-admission.js';
import { createQueueAvailability } from '../../integrations/queue/queue-connection.js';
import { buildJobFingerprint } from '../../integrations/queue/job-fingerprint.js';
import { AppError } from '../../shared/errors/AppError.js';
import { findOwnedJob } from './job-query.service.js';

const id = z.string().regex(/^[a-f\d]{24}$/i);
const jobId = z.uuid();
const missing = () =>
  new AppError('Analysis job not found.', { statusCode: 404, code: 'NOT_FOUND' });
export function createJobRouter({ config }) {
  const router = Router();
  const availability = createQueueAvailability(config);
  router.closeResources = () => availability.close();
  router.use('/analysis-jobs', requireAuth(createAuthService({ config })), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.post('/analysis-jobs', requireCsrf(config), async (req, res) => {
    const data = z
      .object({
        resumeId: id,
        resumeVersionId: id.optional(),
        jobId: id,
        consent: z.boolean().default(false)
      })
      .strict()
      .parse(req.body);
    const owner = req.auth.user.id;
    const [resume, job, version] = await Promise.all([
      Resume.findOne({ _id: data.resumeId, owner, deleting: { $ne: true } }).lean(),
      JobDescription.findOne({ _id: data.jobId, owner }).lean(),
      data.resumeVersionId
        ? ResumeVersion.findOne({
            _id: data.resumeVersionId,
            resume: data.resumeId,
            owner,
            deletedAt: null
          }).lean()
        : null
    ]);
    if (!resume || !job || (data.resumeVersionId && !version)) throw missing();
    const provider = getProvider(config);
    if (provider.name === 'gemini' && !data.consent)
      throw new AppError('Consent is required before sending data to Gemini.', {
        statusCode: 400,
        code: 'AI_CONSENT_REQUIRED'
      });
    await availability.verify();
    const hash = (text) => createHash('sha256').update(text).digest('hex');
    const resumeHash = hash(version?.text ?? resume.text);
    const jobHash = hash(job.description);
    const fingerprint = buildJobFingerprint({
      owner,
      resumeHash,
      jobHash,
      resumeVersionId: data.resumeVersionId,
      provider,
      config
    });
    const entry = {
      jobId: randomUUID(),
      owner,
      fingerprint,
      resumeId: data.resumeId,
      ...(data.resumeVersionId ? { resumeVersionId: data.resumeVersionId } : {}),
      jobDescriptionId: data.jobId,
      resumeHash,
      jobHash,
      consent: data.consent,
      strategy: config.AI_STRATEGY,
      acceptedAt: new Date()
    };
    const result = await reserveDurableAdmission({
      entry,
      userLimit: config.USER_PENDING_LIMIT,
      globalLimit: config.GLOBAL_PENDING_LIMIT
    });
    if (result.status === 'global_limit' || result.status === 'user_limit')
      throw new AppError('The analysis queue is full. Please try again shortly.', {
        statusCode: 429,
        code: 'QUEUE_FULL'
      });
    if (!['reserved', 'duplicate'].includes(result.status))
      throw new AppError('The queue is busy. Please retry.', {
        statusCode: 503,
        code: 'QUEUE_BUSY'
      });
    res.status(202).json({ jobId: result.jobId, coalesced: result.status === 'duplicate' });
  });
  router.get('/analysis-jobs/:id', async (req, res) => {
    const idValue = jobId.safeParse(req.params.id);
    if (!idValue.success) throw missing();
    const owner = req.auth.user.id;
    const job = await findOwnedJob({ id: idValue.data, owner });
    if (!job) throw missing();
    res.json({ job });
  });
  router.post('/analysis-jobs/:id/cancel', requireCsrf(config), async (req, res) => {
    const parsed = jobId.safeParse(req.params.id);
    if (!parsed.success) throw missing();
    const owner = req.auth.user.id;
    const entry = (await listDurableAdmissions()).find(
      (item) => item.owner === owner && item.jobId === parsed.data
    );
    let job = await AnalysisJob.findOne({ _id: parsed.data, owner }).lean();
    if (!job && !entry) throw missing();
    if (!job && entry) {
      try {
        await AnalysisJob.create({
          _id: entry.jobId,
          owner,
          resumeId: entry.resumeId,
          ...(entry.resumeVersionId ? { resumeVersionId: entry.resumeVersionId } : {}),
          jobDescriptionId: entry.jobDescriptionId,
          fingerprint: entry.fingerprint,
          resumeHash: entry.resumeHash,
          jobHash: entry.jobHash,
          consent: entry.consent,
          strategy: entry.strategy,
          acceptedAt: entry.acceptedAt,
          status: 'cancelled'
        });
      } catch (error) {
        if (error?.code !== 11000) throw error;
      }
      job = await AnalysisJob.findOne({ _id: parsed.data, owner }).lean();
    }
    if (!job) throw missing();
    if (job.status === 'running') {
      const requested = await AnalysisJob.findOneAndUpdate(
        { _id: parsed.data, owner, status: 'running' },
        { $set: { cancelRequested: true } },
        { returnDocument: 'after' }
      ).lean();
      if (!requested)
        throw new AppError('This job has reached validation and can no longer be cancelled.', {
          statusCode: 409,
          code: 'JOB_NOT_CANCELLABLE'
        });
      return res.json({
        job: { _id: requested._id, status: requested.status, cancelRequested: true }
      });
    }
    if (job.status !== 'cancelled') {
      const updated = await AnalysisJob.findOneAndUpdate(
        { _id: parsed.data, owner, status: { $in: ['initializing', 'queued'] } },
        { $set: { status: 'cancelled' } },
        { returnDocument: 'after' }
      ).lean();
      if (!updated)
        throw new AppError('This job has started or finished and cannot be cancelled.', {
          statusCode: 409,
          code: 'JOB_NOT_CANCELLABLE'
        });
      job = updated;
    }
    if (entry)
      await releaseDurableAdmission({ jobId: entry.jobId, owner, fingerprint: entry.fingerprint });
    res.json({ job: { _id: job._id, status: job.status } });
  });
  return router;
}
