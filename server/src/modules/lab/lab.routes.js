import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { createAuthService } from '../auth/auth.service.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { AIExecution } from '../analysis/analysis.models.js';
import { runBenchmark, evaluateMock } from './lab.service.js';

export function createLabRouter({ config }) {
  const router = Router();
  router.use('/lab', requireAuth(createAuthService({ config })), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/lab/executions', async (req, res) => {
    const executions = await AIExecution.find({ owner: req.auth.user.id })
      .select('correlationId status provider model durationMs events errorCode createdAt usage')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    res.json({ executions });
  });
  router.post(
    '/lab/benchmark',
    requireCsrf(config),
    rateLimit({ windowMs: 60_000, limit: 6, standardHeaders: 'draft-8', legacyHeaders: false }),
    async (req, res) => {
      const { sampleCount } = z
        .object({ sampleCount: z.number().int().min(1).max(100) })
        .strict()
        .parse(req.body);
      const report = await runBenchmark({ sampleCount, isCancelled: () => res.destroyed });
      if (!res.destroyed) res.json({ ...report, evaluation: await evaluateMock() });
    }
  );
  return router;
}
