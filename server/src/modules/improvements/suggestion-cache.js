import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import {
  buildAnalysisCacheKey,
  createAnalysisCache
} from '../../integrations/cache/analysis-cache.js';
import { validateRewrite } from './rewrite.validation.js';

const schema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, required: true },
    version: { type: mongoose.Schema.Types.ObjectId, required: true },
    suggestion: { type: String, required: true, maxlength: 1500 },
    generation: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, required: true, index: { expires: 0 } }
  },
  { timestamps: true }
);
const SuggestionCache =
  mongoose.models.SuggestionCache || mongoose.model('SuggestionCache', schema);
export async function deleteSuggestionCaches(owner, versionIds) {
  await SuggestionCache.deleteMany({ owner, version: { $in: versionIds } });
}
export async function clearSuggestionCaches(owner, generation) {
  await SuggestionCache.deleteMany({
    owner,
    $or: [{ generation: { $lt: generation } }, { generation: { $exists: false } }]
  });
}
export function suggestionCacheKey({ owner, version, bullet, provider, config, generation = 0 }) {
  return buildAnalysisCacheKey({
    owner,
    resumeHash: version.contentHash,
    jobHash: createHash('sha256').update(bullet).digest('hex'),
    provider: provider.name,
    model: provider.model,
    promptVersion: 'rewrite-v1',
    schemaVersion: 'rewrite-schema-v1',
    configuration: {
      versionId: String(version._id),
      generation,
      maxOutputTokens: config.AI_MAX_OUTPUT_TOKENS,
      validator: 'substantive-tokens-v1'
    }
  });
}
export async function readCachedSuggestion({ config, key, owner, versionId, bullet }) {
  let cache;
  try {
    cache = createAnalysisCache({ config });
    const id = await cache.get(key);
    if (!id || !mongoose.isValidObjectId(id)) return null;
    const record = await SuggestionCache.findOne({
      _id: id,
      owner,
      version: versionId,
      expiresAt: { $gt: new Date() }
    });
    return record ? validateRewrite(bullet, record.suggestion) : null;
  } catch {
    return null;
  } finally {
    if (cache) await cache.close();
  }
}
export async function writeCachedSuggestion({
  config,
  key,
  owner,
  versionId,
  suggestion,
  generation = 0
}) {
  let cache;
  try {
    cache = createAnalysisCache({ config });
    if (!(await cache.available())) return;
    const record = await SuggestionCache.create({
      owner,
      version: versionId,
      generation,
      suggestion,
      expiresAt: new Date(Date.now() + config.CACHE_TTL_SECONDS * 1000)
    });
    await cache.set(key, record.id);
  } catch {
    /* Cache degradation must not fail a validated suggestion. */
  } finally {
    if (cache) await cache.close();
  }
}
