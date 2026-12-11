import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import Redis from 'ioredis';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { reserveAdmission, releaseAdmission } from '../src/integrations/queue/admission.js';
import { verifyQueueConfiguration } from '../src/integrations/queue/queue-connection.js';
import { createAnalysisCache } from '../src/integrations/cache/analysis-cache.js';

const queueUrl = process.env.TEST_QUEUE_REDIS_URL;
const cacheUrl = process.env.TEST_CACHE_REDIS_URL;
const suite = queueUrl && cacheUrl ? describe : describe.skip;
suite('Redis-compatible integration', () => {
  it('enforces concurrent admission and coalesces duplicates atomically', async () => {
    const redis = new Redis(queueUrl, { maxRetriesPerRequest: 1 });
    const scope = randomUUID();
    const owner = `test-${scope}`;
    try {
      const { version } = await verifyQueueConfiguration(redis);
      const [major, minor] = version.split('.').map(Number);
      expect(major > 6 || (major === 6 && minor >= 2)).toBe(true);
      const entries = Array.from({ length: 8 }, (_, index) => ({
        owner,
        fingerprint: `${scope}-${index}`,
        jobId: `${scope}-${index}`,
        userLimit: 3,
        globalLimit: 100
      }));
      const results = await Promise.all(entries.map((entry) => reserveAdmission(redis, entry)));
      const accepted = entries.filter((_, index) => results[index].status === 'reserved');
      expect(accepted).toHaveLength(3);
      expect(results.filter((item) => item.status === 'user_limit')).toHaveLength(5);
      const duplicate = await reserveAdmission(redis, { ...accepted[0], jobId: randomUUID() });
      expect(duplicate.status).toBe('duplicate');
      expect(duplicate.jobId).toBe(accepted[0].jobId);
      await Promise.all(accepted.map((entry) => releaseAdmission(redis, entry)));
    } finally {
      redis.disconnect();
    }
  }, 30000);
  it('enforces a global limit across different users', async () => {
    const redis = new Redis(queueUrl, { maxRetriesPerRequest: 1 });
    const scope = randomUUID();
    const entries = Array.from({ length: 3 }, (_, index) => ({
      owner: `${scope}-owner-${index}`,
      fingerprint: `${scope}-global-${index}`,
      jobId: `${scope}-job-${index}`,
      userLimit: 3,
      globalLimit: 2
    }));
    try {
      const results = await Promise.all(entries.map((entry) => reserveAdmission(redis, entry)));
      expect(results.filter((item) => item.status === 'reserved')).toHaveLength(2);
      expect(results.filter((item) => item.status === 'global_limit')).toHaveLength(1);
      await Promise.all(
        entries
          .filter((_, index) => results[index].status === 'reserved')
          .map((entry) => releaseAdmission(redis, entry))
      );
    } finally {
      redis.disconnect();
    }
  }, 30000);
  it('uses separate cache TTL and processes a BullMQ job', async () => {
    const id = randomUUID();
    const cache = createAnalysisCache({
      config: { QUEUE_REDIS_URL: queueUrl, CACHE_REDIS_URL: cacheUrl, CACHE_TTL_SECONDS: 60 }
    });
    const producerConnection = new Redis(queueUrl, { maxRetriesPerRequest: 1 });
    const workerConnection = new Redis(queueUrl, { maxRetriesPerRequest: null });
    const eventConnection = new Redis(queueUrl, { maxRetriesPerRequest: null });
    const queue = new Queue(`phase7-test-${id}`, { connection: producerConnection });
    const events = new QueueEvents(queue.name, { connection: eventConnection });
    let worker = new Worker(
      queue.name,
      async (job) => {
        if (job.data.failOnce && job.attemptsMade === 0)
          throw new Error('synthetic transient failure');
        return { doubled: job.data.value * 2 };
      },
      { connection: workerConnection }
    );
    try {
      expect(await cache.get(`test:${id}`)).toBeNull();
      expect(await cache.set(`test:${id}`, 'validated-id')).toBe(true);
      expect(await cache.get(`test:${id}`)).toBe('validated-id');
      expect(await cache.invalidate(`test:${id}`)).toBe(true);
      await events.waitUntilReady();
      const job = await queue.add(
        'synthetic',
        { value: 2, failOnce: true },
        { attempts: 2, backoff: { type: 'fixed', delay: 20 }, removeOnComplete: true }
      );
      expect(await job.waitUntilFinished(events, 10000)).toEqual({ doubled: 4 });
      await worker.close();
      const waiting = await queue.add('synthetic', { value: 3 }, { removeOnComplete: true });
      worker = new Worker(queue.name, async (nextJob) => ({ doubled: nextJob.data.value * 2 }), {
        connection: workerConnection
      });
      expect(await waiting.waitUntilFinished(events, 10000)).toEqual({ doubled: 6 });
    } finally {
      await worker.close();
      await events.close();
      await queue.close();
      producerConnection.disconnect();
      workerConnection.disconnect();
      eventConnection.disconnect();
      await cache.close();
    }
  }, 30000);
});
