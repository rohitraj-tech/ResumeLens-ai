import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { createAuthService } from '../auth/auth.service.js';
import { AppError } from '../../shared/errors/AppError.js';
import { Analysis, AIExecution } from './analysis.models.js';
import { ResumeVersion } from '../documents/document.models.js';
import { runAnalysis } from './analysis.service.js';

const id = z.string().regex(/^[a-f\d]{24}$/i);
export function createAnalysisRouter({ config }) {
  const router = Router();
  router.use(requireAuth(createAuthService({ config })), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/analysis/config', (_req, res) =>
    res.json({
      provider: config.AI_PROVIDER,
      model: config.AI_PROVIDER === 'mock' ? 'deterministic-demo-v2' : config.AI_MODEL,
      external: config.AI_PROVIDER === 'gemini'
    })
  );
  router.post('/analyses', requireCsrf(config), async (req, res) => {
    const data = z
      .object({
        resumeId: id,
        resumeVersionId: id.optional(),
        jobId: id,
        consent: z.boolean().default(false)
      })
      .strict()
      .parse(req.body);
    const correlationId = /^[a-zA-Z0-9-]{1,64}$/.test(req.id) ? req.id : undefined;
    const analysis = await runAnalysis({ owner: req.auth.user.id, ...data, config, correlationId });
    res.status(201).json({ analysis });
  });
  router.get('/analyses', async (req, res) => {
    const params = z
      .object({
        page: z.coerce.number().int().min(1).max(10000).default(1),
        limit: z.coerce.number().int().min(1).max(50).default(20),
        search: z.string().trim().max(100).default(''),
        from: z.iso.date().optional(),
        to: z.iso.date().optional(),
        sort: z.enum(['newest', 'oldest', 'score_high', 'score_low']).default('newest'),
        status: z.enum(['completed', 'failed']).default('completed')
      })
      .strict()
      .parse(req.query);
    const filter = { owner: req.auth.user.id };
    if (params.status === 'failed') filter.status = 'failed';
    if (params.search) {
      const escaped = params.search
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { jobTitleSearch: { $regex: `^${escaped}` } },
        { companySearch: { $regex: `^${escaped}` } }
      ];
    }
    if (params.from || params.to) {
      filter.createdAt = {};
      if (params.from) filter.createdAt.$gte = new Date(`${params.from}T00:00:00.000Z`);
      if (params.to)
        filter.createdAt.$lt = new Date(
          new Date(`${params.to}T00:00:00.000Z`).getTime() + 86400000
        );
    }
    const order = {
      newest: { createdAt: -1, _id: -1 },
      oldest: { createdAt: 1, _id: 1 },
      score_high: { 'scoring.total': -1, _id: -1 },
      score_low: { 'scoring.total': 1, _id: 1 }
    };
    const model = params.status === 'failed' ? AIExecution : Analysis;
    const sort =
      params.status === 'failed' && params.sort.startsWith('score_')
        ? order.newest
        : order[params.sort];
    const [items, total] = await Promise.all([
      model
        .find(filter)
        .select(
          'jobTitle company jobId resumeId resumeVersionId scoring provider model createdAt status errorCode'
        )
        .sort(sort)
        .skip((params.page - 1) * params.limit)
        .limit(params.limit)
        .lean(),
      model.countDocuments(filter)
    ]);
    res.json({ items, total, ...params });
  });
  router.delete('/analysis-failures/:id', requireCsrf(config), async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      throw new AppError('Execution not found.', { statusCode: 404, code: 'NOT_FOUND' });
    const result = await AIExecution.deleteOne({
      _id: req.params.id,
      owner: req.auth.user.id,
      status: 'failed'
    });
    if (!result.deletedCount)
      throw new AppError('Execution not found.', { statusCode: 404, code: 'NOT_FOUND' });
    res.status(204).end();
  });
  router.get('/analyses/:id', async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      throw new AppError('Analysis not found.', { statusCode: 404, code: 'NOT_FOUND' });
    const analysis = await Analysis.findOne({ _id: req.params.id, owner: req.auth.user.id }).select(
      '+resumeSnapshot +jobSnapshot'
    );
    if (!analysis)
      throw new AppError('Analysis not found.', { statusCode: 404, code: 'NOT_FOUND' });
    const execution = await AIExecution.findOne({
      owner: req.auth.user.id,
      analysisId: analysis._id
    }).select(
      'provider model promptVersion status durationMs usage createdAt correlationId events errorCode'
    );
    res.json({ analysis, execution });
  });
  router.delete('/analyses/:id', requireCsrf(config), async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      throw new AppError('Analysis not found.', { statusCode: 404, code: 'NOT_FOUND' });
    const analysis = await Analysis.findOneAndDelete({
      _id: req.params.id,
      owner: req.auth.user.id
    });
    if (!analysis)
      throw new AppError('Analysis not found.', { statusCode: 404, code: 'NOT_FOUND' });
    await AIExecution.deleteMany({ owner: req.auth.user.id, analysisId: analysis._id });
    if (analysis.resumeVersionId)
      await ResumeVersion.updateOne(
        { _id: analysis.resumeVersionId, owner: req.auth.user.id, analysisCount: { $gt: 0 } },
        { $inc: { analysisCount: -1 } }
      );
    res.status(204).end();
  });
  return router;
}
