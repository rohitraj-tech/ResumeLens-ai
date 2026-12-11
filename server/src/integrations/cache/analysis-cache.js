import { createHash, randomUUID } from 'node:crypto';
import Redis from 'ioredis';

export const CACHE_SCHEMA_VERSION = 'analysis-cache-v1';
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, stable(value[key])])
    );
  return value;
}
export function buildAnalysisCacheKey({
  owner,
  resumeHash,
  jobHash,
  provider,
  model,
  promptVersion,
  schemaVersion,
  configuration
}) {
  const material = JSON.stringify(
    stable({
      owner: String(owner),
      resumeHash,
      jobHash,
      provider,
      model,
      promptVersion,
      schemaVersion,
      configuration
    })
  );
  return `resumelens:analysis:${CACHE_SCHEMA_VERSION}:${createHash('sha256').update(material).digest('hex')}`;
}
export function distinctRedisEndpoints(queueUrl, cacheUrl) {
  const queue = new URL(queueUrl);
  const cache = new URL(cacheUrl);
  const canonical = (host) =>
    ['localhost', '127.0.0.1', '[::1]', '::1'].includes(host.toLowerCase())
      ? 'loopback'
      : host.toLowerCase();
  return (
    canonical(queue.hostname) !== canonical(cache.hostname) ||
    (queue.port || '6379') !== (cache.port || '6379')
  );
}
const releaseScript =
  "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end";
export function createAnalysisCache({ config, client, queueClient }) {
  if (!distinctRedisEndpoints(config.QUEUE_REDIS_URL, config.CACHE_REDIS_URL))
    throw new Error('Cache and queue must use separate Redis instances.');
  const redis =
    client ||
    new Redis(config.CACHE_REDIS_URL, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 800,
      retryStrategy: () => null
    });
  const queueRedis =
    queueClient ||
    new Redis(config.QUEUE_REDIS_URL, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 800,
      retryStrategy: () => null
    });
  redis.on('error', () => {});
  queueRedis.on('error', () => {});
  let verified = false;
  async function ready() {
    if (verified && redis.status === 'ready') return true;
    await Promise.all(
      [redis, queueRedis].map((connection) =>
        connection.status === 'wait' || connection.status === 'end'
          ? connection.connect()
          : Promise.resolve()
      )
    );
    const [memory, policy, cacheInfo, queueInfo, queuePolicy] = await Promise.all([
      redis.config('GET', 'maxmemory'),
      redis.config('GET', 'maxmemory-policy'),
      redis.info('server'),
      queueRedis.info('server'),
      queueRedis.config('GET', 'maxmemory-policy')
    ]);
    const runId = (info) => /^run_id:([^\r\n]+)/m.exec(info)?.[1];
    verified =
      Number(memory[1]) > 0 &&
      ['allkeys-lru', 'allkeys-lfu', 'allkeys-random'].includes(policy[1]) &&
      queuePolicy[1] === 'noeviction' &&
      Boolean(runId(cacheInfo) && runId(queueInfo) && runId(cacheInfo) !== runId(queueInfo));
    return verified;
  }
  async function safe(fn, fallback) {
    try {
      if (!(await ready())) return fallback;
      return await fn();
    } catch {
      verified = false;
      return fallback;
    }
  }
  return {
    async available() {
      return safe(async () => true, false);
    },
    async get(key) {
      return safe(async () => {
        const value = await redis.get(key);
        const stat = `resumelens:cache:stats:${value ? 'hits' : 'misses'}`;
        await redis.multi().incr(stat).expire(stat, config.CACHE_TTL_SECONDS).exec();
        return value;
      }, null);
    },
    async set(key, analysisId) {
      return safe(async () => {
        await redis.set(key, String(analysisId), 'EX', config.CACHE_TTL_SECONDS);
        return true;
      }, false);
    },
    async invalidate(key) {
      return safe(async () => {
        await redis.del(key);
        return true;
      }, false);
    },
    async claim(key, milliseconds = 30000) {
      const token = randomUUID();
      return safe(
        async () =>
          (await redis.set(`${key}:lock`, token, 'PX', milliseconds, 'NX')) === 'OK' ? token : null,
        null
      );
    },
    async release(key, token) {
      return safe(async () => {
        await redis.eval(releaseScript, 1, `${key}:lock`, token);
        return true;
      }, false);
    },
    async close() {
      redis.disconnect();
      queueRedis.disconnect();
    }
  };
}
