import { describe, expect, it, vi } from 'vitest';
import {
  buildAnalysisCacheKey,
  distinctRedisEndpoints,
  createAnalysisCache
} from '../src/integrations/cache/analysis-cache.js';
import { suggestionCacheKey } from '../src/modules/improvements/suggestion-cache.js';

const base = {
  owner: 'user-a',
  resumeHash: 'resume',
  jobHash: 'job',
  provider: 'mock',
  model: 'demo',
  promptVersion: 'v1',
  schemaVersion: 'v1',
  configuration: { strategy: 'grouped', weights: { required: 0.4, preferred: 0.15 } }
};
describe('analysis cache isolation', () => {
  it('changes suggestion keys when a user clears their cache', () => {
    const input = {
      owner: 'owner',
      version: { _id: 'version', contentHash: 'hash' },
      bullet: 'Synthetic',
      provider: { name: 'mock', model: 'model' },
      config: { AI_MAX_OUTPUT_TOKENS: 1024 }
    };
    expect(suggestionCacheKey({ ...input, generation: 0 })).not.toBe(
      suggestionCacheKey({ ...input, generation: 1 })
    );
    expect(suggestionCacheKey({ ...input, generation: 1 })).toBe(
      suggestionCacheKey({ ...input, generation: 1 })
    );
  });
  it('is stable across object key order and scopes every analysis input', () => {
    const key = buildAnalysisCacheKey(base);
    expect(key).toBe(
      buildAnalysisCacheKey({
        ...base,
        configuration: { weights: { preferred: 0.15, required: 0.4 }, strategy: 'grouped' }
      })
    );
    for (const field of [
      'owner',
      'resumeHash',
      'jobHash',
      'provider',
      'model',
      'promptVersion',
      'schemaVersion'
    ])
      expect(buildAnalysisCacheKey({ ...base, [field]: 'changed' })).not.toBe(key);
    expect(buildAnalysisCacheKey({ ...base, configuration: { strategy: 'sequential' } })).not.toBe(
      key
    );
    expect(key).not.toContain('user-a');
  });
  it('rejects queue and cache sharing the same Redis instance even with different databases', () => {
    expect(distinctRedisEndpoints('redis://127.0.0.1:6379/0', 'redis://127.0.0.1:6379/1')).toBe(
      false
    );
    expect(distinctRedisEndpoints('redis://127.0.0.1:6379', 'redis://127.0.0.1:6380')).toBe(true);
  });
  it('uses TTL, records hit/miss and degrades on cache errors', async () => {
    const pipeline = {
      incr: vi.fn().mockReturnThis(),
      expire: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([])
    };
    const redis = {
      status: 'ready',
      on: vi.fn(),
      info: vi.fn().mockResolvedValue('run_id:cache-instance\r\n'),
      config: vi.fn(async (_command, key) => [key, key === 'maxmemory' ? '10000' : 'allkeys-lru']),
      get: vi
        .fn()
        .mockResolvedValueOnce('analysis-id')
        .mockResolvedValueOnce(null)
        .mockRejectedValueOnce(new Error('offline')),
      set: vi.fn().mockResolvedValue('OK'),
      del: vi.fn().mockResolvedValue(1),
      multi: vi.fn(() => pipeline),
      disconnect: vi.fn()
    };
    const cache = createAnalysisCache({
      config: {
        QUEUE_REDIS_URL: 'redis://127.0.0.1:6379',
        CACHE_REDIS_URL: 'redis://127.0.0.1:6380',
        CACHE_TTL_SECONDS: 86400
      },
      client: redis,
      queueClient: {
        status: 'ready',
        on: vi.fn(),
        info: vi.fn().mockResolvedValue('run_id:queue-instance\r\n'),
        config: vi.fn().mockResolvedValue(['maxmemory-policy', 'noeviction']),
        disconnect: vi.fn()
      }
    });
    expect(await cache.get('key')).toBe('analysis-id');
    expect(await cache.get('key')).toBeNull();
    expect(await cache.get('key')).toBeNull();
    expect(pipeline.incr).toHaveBeenCalledWith('resumelens:cache:stats:hits');
    expect(pipeline.incr).toHaveBeenCalledWith('resumelens:cache:stats:misses');
    expect(await cache.set('key', 'analysis-id')).toBe(true);
    expect(redis.set).toHaveBeenCalledWith('key', 'analysis-id', 'EX', 86400);
    expect(await cache.invalidate('key')).toBe(true);
    await cache.close();
  });
  it('refuses to cache if two hostnames resolve to the same Redis server', async () => {
    const redis = {
      status: 'ready',
      on: vi.fn(),
      info: vi.fn().mockResolvedValue('run_id:same\r\n'),
      config: vi.fn(async (_cmd, key) => [key, key === 'maxmemory' ? '10000' : 'allkeys-lru']),
      get: vi.fn(),
      disconnect: vi.fn()
    };
    const queueClient = {
      status: 'ready',
      on: vi.fn(),
      info: vi.fn().mockResolvedValue('run_id:same\r\n'),
      config: vi.fn().mockResolvedValue(['maxmemory-policy', 'noeviction']),
      disconnect: vi.fn()
    };
    const cache = createAnalysisCache({
      config: {
        QUEUE_REDIS_URL: 'redis://server-a:6379',
        CACHE_REDIS_URL: 'redis://server-b:6379',
        CACHE_TTL_SECONDS: 60
      },
      client: redis,
      queueClient
    });
    expect(await cache.get('key')).toBeNull();
    expect(redis.get).not.toHaveBeenCalled();
    await cache.close();
  });
});
