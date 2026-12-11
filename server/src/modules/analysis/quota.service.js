import { AIQuota } from './analysis.models.js';
import { AppError } from '../../shared/errors/AppError.js';
export async function reserveQuota({
  provider,
  estimatedTokens,
  config,
  quotas = AIQuota,
  now = new Date()
}) {
  if (estimatedTokens > config.AI_DAILY_TOKEN_CAP || config.AI_DAILY_REQUEST_CAP < 1)
    throw new AppError(
      'Daily AI usage limit reached. Your inputs remain saved; try again tomorrow.',
      { statusCode: 429, code: 'AI_QUOTA_EXHAUSTED' }
    );
  const date = now.toISOString().slice(0, 10);
  const id = `${provider}:${date}`;
  const expiresAt = new Date(`${date}T00:00:00.000Z`);
  expiresAt.setUTCDate(expiresAt.getUTCDate() + 8);
  const filter = {
    _id: id,
    requests: { $lt: config.AI_DAILY_REQUEST_CAP },
    reservedTokens: { $lte: config.AI_DAILY_TOKEN_CAP - estimatedTokens }
  };
  const update = {
    $inc: { requests: 1, reservedTokens: estimatedTokens },
    $setOnInsert: { expiresAt }
  };
  try {
    await quotas.findOneAndUpdate(filter, update, {
      upsert: true,
      returnDocument: 'after',
      setDefaultsOnInsert: false
    });
  } catch (error) {
    if (error.code === 11000) {
      // A concurrent request may have created today's counter; retry against it without upsert.
      const reserved = await quotas.findOneAndUpdate(filter, update, {
        upsert: false,
        returnDocument: 'after'
      });
      if (reserved) return id;
      throw new AppError(
        'Daily AI usage limit reached. Your inputs remain saved; try again tomorrow.',
        { statusCode: 429, code: 'AI_QUOTA_EXHAUSTED' }
      );
    }
    throw error;
  }
  return id;
}
export async function recordUsage(id, totalTokens) {
  if (Number.isFinite(totalTokens) && totalTokens >= 0)
    await AIQuota.updateOne({ _id: id }, { $inc: { actualTokens: totalTokens } });
}
