import { Router } from 'express';
import mongoose from 'mongoose';
import { Analysis } from '../analysis/analysis.models.js';
import { createAuthService } from '../auth/auth.service.js';
import { requireAuth } from '../../middleware/auth.js';
import { AppError } from '../../shared/errors/AppError.js';
import { analysisPdf, skillGapCsv } from './reports.service.js';

export function createReportsRouter({ config }) {
  const router = Router();
  router.get(
    '/analyses/:id/report/:format',
    requireAuth(createAuthService({ config })),
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const { id, format } = req.params;
      if (!mongoose.isValidObjectId(id) || !['pdf', 'csv', 'json'].includes(format))
        throw new AppError('Report not found.', { statusCode: 404, code: 'NOT_FOUND' });
      const analysis = await Analysis.findOne({ _id: id, owner: req.auth.user.id })
        .select('jobTitle company createdAt provider model promptVersion scoring result')
        .lean();
      if (!analysis)
        throw new AppError('Report not found.', { statusCode: 404, code: 'NOT_FOUND' });
      res.attachment(`resumelens-analysis-${id}.${format}`);
      if (format === 'csv') return res.type('text/csv; charset=utf-8').send(skillGapCsv(analysis));
      if (format === 'json')
        return res
          .type('application/json')
          .send(JSON.stringify({ reportVersion: 1, analysis }, null, 2));
      res.type('application/pdf');
      const pdf = analysisPdf(analysis);
      pdf.on('error', () => res.destroy());
      pdf.pipe(res);
    }
  );
  return router;
}
