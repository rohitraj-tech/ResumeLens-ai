import { Router } from 'express';
import { z } from 'zod';
import { createAuthService } from '../auth/auth.service.js';
import { requireAuth } from '../../middleware/auth.js';
import { Resume } from '../documents/document.models.js';
import { AppError } from '../../shared/errors/AppError.js';
import { getOpenings, matchOpenings, matchingSkills } from './opportunities.service.js';
import { getIndiaJobs } from './india-jobs.service.js';

const querySchema = z
  .object({
    interest: z.string().trim().min(2).max(100),
    location: z.enum(['india_remote', 'india', 'remote']).default('india_remote'),
    resumeId: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .optional()
  })
  .strict();
export function createOpportunitiesRouter({ config }) {
  const router = Router();
  router.get(
    '/opportunities/india',
    requireAuth(createAuthService({ config })),
    async (req, res) => {
      const query = z
        .object({
          interest: z.string().trim().max(100).default(''),
          city: z.string().trim().max(100).default(''),
          type: z.enum(['', 'full-time', 'part-time', 'internship', 'work-from-home']).default(''),
          page: z.coerce.number().int().min(1).max(50).default(1),
          resumeId: z
            .string()
            .regex(/^[a-f\d]{24}$/i)
            .optional()
        })
        .strict()
        .parse(req.query);
      let resumeText = '';
      if (query.resumeId) {
        const resume = await Resume.findOne({
          _id: query.resumeId,
          owner: req.auth.user.id,
          deleting: false
        })
          .select('text')
          .lean();
        if (!resume)
          throw new AppError('Resume not found.', { statusCode: 404, code: 'NOT_FOUND' });
        resumeText = resume.text;
      }
      const result = await getIndiaJobs(query);
      res.set('Cache-Control', 'no-store').json({
        ...result,
        source: 'Youth4work',
        items: result.items.map((item) => ({
          ...item,
          skillMatches: matchingSkills(resumeText, `${item.title} ${item.skills}`)
        }))
      });
    }
  );
  router.get('/opportunities', requireAuth(createAuthService({ config })), async (req, res) => {
    const query = querySchema.parse(req.query);
    let resumeText = '';
    if (query.resumeId) {
      const resume = await Resume.findOne({
        _id: query.resumeId,
        owner: req.auth.user.id,
        deleting: false
      })
        .select('text')
        .lean();
      if (!resume) throw new AppError('Resume not found.', { statusCode: 404, code: 'NOT_FOUND' });
      resumeText = resume.text;
    }
    const items = matchOpenings(await getOpenings(), { ...query, resumeText });
    res.set('Cache-Control', 'no-store').json({
      items,
      source: 'Arbeitnow',
      limitation:
        'Recent feed page only. Remote roles may have geographic restrictions; confirm eligibility with the employer.'
    });
  });
  return router;
}
