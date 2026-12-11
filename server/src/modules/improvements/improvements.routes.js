import { Router } from 'express';
import { z } from 'zod';
import { createAuthService } from '../auth/auth.service.js';
import { User } from '../auth/auth.models.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { ResumeVersion } from '../documents/document.models.js';
import { getProvider, generateWithTimeout } from '../analysis/analysis.service.js';
import { reserveQuota, recordUsage } from '../analysis/quota.service.js';
import { redactContact } from '../analysis/analysis.validation.js';
import { rewriteSchema } from './rewrite.schema.js';
import { validateRewrite } from './rewrite.validation.js';
import { AppError } from '../../shared/errors/AppError.js';
import { withResumeOperation } from '../versions/resume-lock.js';
import {
  readCachedSuggestion,
  suggestionCacheKey,
  writeCachedSuggestion
} from './suggestion-cache.js';

const id = z.string().regex(/^[a-f\d]{24}$/i);
export function createImprovementsRouter({ config }) {
  const router = Router();
  router.use(requireAuth(createAuthService({ config })), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.post('/improvements/suggest', requireCsrf(config), async (req, res) => {
    const data = z
      .object({
        resumeId: id,
        versionId: id,
        bullet: z.string().min(1).max(1000),
        consent: z.boolean().default(false)
      })
      .strict()
      .parse(req.body);
    const owner = req.auth.user.id;
    const exists = await ResumeVersion.exists({
      _id: data.versionId,
      resume: data.resumeId,
      owner,
      deletedAt: null
    });
    if (!exists) throw new AppError('Version not found.', { statusCode: 404, code: 'NOT_FOUND' });
    const result = await withResumeOperation(owner, data.resumeId, async () => {
      const version = await ResumeVersion.findOneAndUpdate(
        { _id: data.versionId, resume: data.resumeId, owner, deletedAt: null },
        { $inc: { suggestionOperations: 1 } },
        { new: true }
      );
      if (!version)
        throw new AppError('Version not found.', { statusCode: 404, code: 'NOT_FOUND' });
      try {
        if (!version.text.split('\n').includes(data.bullet))
          throw new AppError('The selected line is not in this version.', {
            statusCode: 400,
            code: 'INVALID_BULLET'
          });
        const provider = getProvider(config);
        if (provider.name === 'gemini' && !data.consent)
          throw new AppError('Consent is required before sending text to Gemini.', {
            statusCode: 400,
            code: 'AI_CONSENT_REQUIRED'
          });
        if (provider.name === 'gemini' && redactContact(data.bullet) !== data.bullet)
          throw new AppError(
            'Remove contact details from the selected line before requesting an external suggestion.',
            { statusCode: 400, code: 'CONTACT_DETAILS_PRESENT' }
          );
        const account = await User.findById(owner).select('cacheGeneration').lean();
        if (!account)
          throw new AppError('Account not found.', { statusCode: 404, code: 'NOT_FOUND' });
        const generation = account.cacheGeneration ?? 0;
        const cacheKey = suggestionCacheKey({
          owner,
          version,
          bullet: data.bullet,
          provider,
          config,
          generation
        });
        const cached = await readCachedSuggestion({
          config,
          key: cacheKey,
          owner,
          versionId: version._id,
          bullet: data.bullet
        });
        if (cached)
          return {
            original: data.bullet,
            suggestion: cached,
            explanation:
              'This previously validated suggestion preserves the original content words and numbers. Review the meaning and accuracy before accepting.',
            provider: provider.name,
            model: provider.model,
            versionHash: version.contentHash,
            cached: true
          };
        const estimatedTokens =
          provider.name === 'mock'
            ? 0
            : Buffer.byteLength(data.bullet, 'utf8') + config.AI_MAX_OUTPUT_TOKENS + 4000;
        const globalQuota = await reserveQuota({
          provider: provider.name,
          estimatedTokens,
          config
        });
        const userQuota = await reserveQuota({
          provider: `${provider.name}:user:${owner}`,
          estimatedTokens,
          config: {
            ...config,
            AI_DAILY_REQUEST_CAP: config.AI_USER_DAILY_REQUEST_CAP,
            AI_DAILY_TOKEN_CAP: config.AI_USER_DAILY_TOKEN_CAP
          }
        });
        let response;
        try {
          response = await generateWithTimeout(
            { generate: (input) => provider.rewrite(input) },
            { bullet: data.bullet },
            config.AI_TIMEOUT_MS
          );
        } catch (error) {
          if (error instanceof AppError) throw error;
          throw new AppError('The provider could not generate a suggestion. Please retry.', {
            statusCode: 502,
            code: 'AI_PROVIDER_FAILED'
          });
        }
        await Promise.all([
          recordUsage(globalQuota, response.usage?.totalTokens),
          recordUsage(userQuota, response.usage?.totalTokens)
        ]);
        let raw;
        try {
          if (Buffer.byteLength(response.text, 'utf8') > config.AI_MAX_OUTPUT_BYTES)
            throw new Error('Response too large');
          raw = rewriteSchema.parse(JSON.parse(response.text));
        } catch {
          throw new AppError('The provider returned an invalid suggestion.', {
            statusCode: 502,
            code: 'AI_INVALID_OUTPUT'
          });
        }
        const suggestion = validateRewrite(data.bullet, raw.suggestion);
        await writeCachedSuggestion({
          config,
          key: cacheKey,
          owner,
          versionId: version._id,
          suggestion,
          generation
        });
        return {
          original: data.bullet,
          suggestion,
          explanation:
            'This suggestion changes formatting or connecting words while preserving the original content words and numbers. Review the meaning and accuracy before accepting.',
          provider: provider.name,
          model: provider.model,
          versionHash: version.contentHash,
          cached: false
        };
      } finally {
        await ResumeVersion.updateOne(
          { _id: version._id, owner, suggestionOperations: { $gt: 0 } },
          { $inc: { suggestionOperations: -1 } }
        );
      }
    });
    res.json(result);
  });
  return router;
}
