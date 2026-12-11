import { Router } from 'express';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { createAuthService } from '../auth/auth.service.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { Resume, ResumeVersion } from '../documents/document.models.js';
import { Analysis } from '../analysis/analysis.models.js';
import { AppError } from '../../shared/errors/AppError.js';
import { createVersion, deleteVersion } from './versions.service.js';

const id = z.string().regex(/^[a-f\d]{24}$/i);
const missing = () =>
  new AppError('Resume or version not found.', { statusCode: 404, code: 'NOT_FOUND' });
export function createVersionsRouter({ config }) {
  const router = Router();
  const csrf = requireCsrf(config);
  router.use(requireAuth(createAuthService({ config })), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/resumes/:resumeId/versions', async (req, res) => {
    const resumeId = id.parse(req.params.resumeId);
    const query = z
      .object({
        page: z.coerce.number().int().min(1).max(10000).default(1),
        limit: z.coerce.number().int().min(1).max(50).default(20)
      })
      .strict()
      .parse(req.query);
    if (!(await Resume.exists({ _id: resumeId, owner: req.auth.user.id }))) throw missing();
    const items = await ResumeVersion.find({
      owner: req.auth.user.id,
      resume: resumeId,
      deletedAt: null
    })
      .select('-text')
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit);
    res.json({ items, ...query });
  });
  router.get('/resumes/:resumeId/versions/:versionId', async (req, res) => {
    const resumeId = id.parse(req.params.resumeId);
    const versionId = id.parse(req.params.versionId);
    const version = await ResumeVersion.findOne({
      _id: versionId,
      resume: resumeId,
      owner: req.auth.user.id,
      deletedAt: null
    });
    if (!version) throw missing();
    const analyses = await Analysis.find({
      owner: req.auth.user.id,
      resumeId,
      resumeHash: version.contentHash
    })
      .select('jobId scoring provider createdAt')
      .sort({ createdAt: -1 })
      .limit(50);
    res.json({ version, analyses });
  });
  router.post('/resumes/:resumeId/versions', csrf, async (req, res) => {
    const resumeId = id.parse(req.params.resumeId);
    const data = z
      .object({
        parentId: id,
        expectedHash: z.string().regex(/^[a-f\d]{64}$/),
        text: z.string().min(1).max(config.RESUME_TEXT_MAX_CHARS),
        label: z.string().trim().min(1).max(160),
        changeSummary: z.string().trim().max(500).default('')
      })
      .strict()
      .parse(req.body);
    const version = await createVersion({
      owner: req.auth.user.id,
      resumeId,
      ...data,
      maxChars: config.RESUME_TEXT_MAX_CHARS
    });
    res.status(201).json({ version });
  });
  router.post('/resumes/:resumeId/versions/:versionId/restore', csrf, async (req, res) => {
    const resumeId = id.parse(req.params.resumeId);
    const versionId = id.parse(req.params.versionId);
    const data = z
      .object({
        expectedHash: z.string().regex(/^[a-f\d]{64}$/),
        label: z.string().trim().min(1).max(160)
      })
      .strict()
      .parse(req.body);
    const parent = await ResumeVersion.findOne({
      _id: versionId,
      resume: resumeId,
      owner: req.auth.user.id,
      deletedAt: null
    });
    if (!parent) throw missing();
    const version = await createVersion({
      owner: req.auth.user.id,
      resumeId,
      parentId: versionId,
      expectedHash: data.expectedHash,
      text: parent.text,
      label: data.label,
      changeSummary: 'Restored from a previous version.',
      maxChars: config.RESUME_TEXT_MAX_CHARS
    });
    res.status(201).json({ version });
  });
  router.patch('/resumes/:resumeId/versions/:versionId', csrf, async (req, res) => {
    const resumeId = id.parse(req.params.resumeId);
    const versionId = id.parse(req.params.versionId);
    const data = z
      .object({ label: z.string().trim().min(1).max(160) })
      .strict()
      .parse(req.body);
    const version = await ResumeVersion.findOneAndUpdate(
      { _id: versionId, resume: resumeId, owner: req.auth.user.id, deletedAt: null },
      { $set: { label: data.label } },
      { new: true, runValidators: true }
    );
    if (!version) throw missing();
    res.json({ version });
  });
  router.delete('/resumes/:resumeId/versions/:versionId', csrf, async (req, res) => {
    await deleteVersion({
      owner: req.auth.user.id,
      resumeId: id.parse(req.params.resumeId),
      versionId: id.parse(req.params.versionId)
    });
    res.status(204).end();
  });
  router.get('/analysis-comparisons', async (req, res) => {
    const query = z.object({ first: id, second: id }).strict().parse(req.query);
    const [first, second] = await Promise.all([
      Analysis.findOne({ _id: query.first, owner: req.auth.user.id }).select('+jobSnapshot'),
      Analysis.findOne({ _id: query.second, owner: req.auth.user.id }).select('+jobSnapshot')
    ]);
    if (!first || !second) throw missing();
    const hash = (value) => createHash('sha256').update(value).digest('hex');
    const weights = (analysis) =>
      Object.fromEntries(
        Object.entries(analysis.scoring?.components || {}).map(([key, value]) => [
          key,
          value.weight
        ])
      );
    const compatible = Boolean(
      first.jobSnapshot &&
      second.jobSnapshot &&
      first.scoring?.total != null &&
      second.scoring?.total != null &&
      String(first.jobId) === String(second.jobId) &&
      hash(first.jobSnapshot) === hash(second.jobSnapshot) &&
      first.scoring.version === second.scoring.version &&
      JSON.stringify(weights(first)) === JSON.stringify(weights(second))
    );
    res.json({
      compatible,
      reason: compatible
        ? null
        : 'Scores require the same job description, scoring version, and weights.',
      ...(compatible
        ? {
            first: first.scoring.total,
            second: second.scoring.total,
            difference: Math.round((second.scoring.total - first.scoring.total) * 100) / 100
          }
        : {})
    });
  });
  return router;
}
