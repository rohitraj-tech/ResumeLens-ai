import { buildAnalysisCacheKey } from '../cache/analysis-cache.js';
import { PROMPT_VERSION } from '../ai/gemini.provider.js';

export function buildJobFingerprint({
  owner,
  resumeHash,
  jobHash,
  resumeVersionId,
  provider,
  config
}) {
  return buildAnalysisCacheKey({
    owner,
    resumeHash,
    jobHash,
    provider: provider.name,
    model: provider.model,
    promptVersion: PROMPT_VERSION,
    schemaVersion: 'analysis-schema-v1',
    configuration: {
      strategy: config.AI_STRATEGY,
      weights: config.SCORING_WEIGHTS,
      resumeVersionId: resumeVersionId ? String(resumeVersionId) : null,
      maxOutputTokens: config.AI_MAX_OUTPUT_TOKENS,
      maxOutputBytes: config.AI_MAX_OUTPUT_BYTES
    }
  });
}
