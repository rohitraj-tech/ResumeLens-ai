import { describe, expect, it, vi } from 'vitest';
import {
  createQueueAvailability,
  verifyQueueConfiguration
} from '../src/integrations/queue/queue-connection.js';

function redis({
  version = '7.0.15',
  policy = 'noeviction',
  appendonly = 'yes',
  fsync = 'everysec'
} = {}) {
  return {
    status: 'ready',
    info: async () => `redis_version:${version}\r\n`,
    config: async (_cmd, field) => [
      field,
      { 'maxmemory-policy': policy, appendonly, appendfsync: fsync }[field]
    ]
  };
}
describe('queue configuration safety', () => {
  it('accepts supported Redis with AOF and noeviction', async () => {
    await expect(verifyQueueConfiguration(redis())).resolves.toEqual({
      version: '7.0',
      appendfsync: 'everysec'
    });
  });
  it('rejects old versions, missing AOF and eviction policies', async () => {
    for (const options of [
      { version: '5.0.14' },
      { policy: 'allkeys-lru' },
      { appendonly: 'no' },
      { fsync: 'no' }
    ])
      await expect(verifyQueueConfiguration(redis(options))).rejects.toMatchObject({
        statusCode: 503,
        code: 'QUEUE_UNAVAILABLE'
      });
  });
  it('coalesces configuration checks but verifies availability for every request', async () => {
    const connection = {
      ...redis(),
      on: vi.fn(),
      ping: vi.fn().mockResolvedValue('PONG'),
      disconnect: vi.fn()
    };
    connection.info = vi.fn(connection.info);
    connection.config = vi.fn(connection.config);
    const availability = createQueueAvailability(
      { QUEUE_REDIS_URL: 'redis://127.0.0.1:6390' },
      () => connection
    );
    await Promise.all([availability.verify(), availability.verify(), availability.verify()]);
    expect(connection.info).toHaveBeenCalledTimes(1);
    expect(connection.config).toHaveBeenCalledTimes(3);
    expect(connection.ping).toHaveBeenCalledTimes(3);
    connection.ping.mockRejectedValueOnce(new Error('offline'));
    await expect(availability.verify()).rejects.toMatchObject({ statusCode: 503 });
    await availability.close();
    expect(connection.disconnect).toHaveBeenCalledOnce();
  });
});
