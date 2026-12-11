import Redis from 'ioredis';
import { Queue } from 'bullmq';
import { AppError } from '../../shared/errors/AppError.js';

export function createQueueConnection(config) {
  const connection = new Redis(config.QUEUE_REDIS_URL, {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 1500
  });
  connection.on('error', () => {});
  const queue = new Queue(config.QUEUE_NAME || 'resume-analysis', { connection });
  queue.on('error', () => {});
  return {
    connection,
    queue,
    async close() {
      await queue.close();
      connection.disconnect();
    }
  };
}
export async function verifyQueueConfiguration(redis) {
  try {
    if (redis.status === 'wait' || redis.status === 'end') await redis.connect();
    if (redis.status !== 'ready')
      await new Promise((resolve, reject) => {
        const cleanup = () => {
          clearTimeout(timer);
          redis.removeListener('ready', onReady);
          redis.removeListener('end', onEnd);
        };
        const onReady = () => {
          cleanup();
          resolve();
        };
        const onEnd = () => {
          cleanup();
          reject(new Error('Redis disconnected'));
        };
        const timer = setTimeout(() => {
          cleanup();
          reject(new Error('Redis readiness timed out'));
        }, 1500);
        redis.once('ready', onReady);
        redis.once('end', onEnd);
        if (redis.status === 'ready') onReady();
      });
    const [info, policy, appendonly, appendfsync] = await Promise.all([
      redis.info('server'),
      redis.config('GET', 'maxmemory-policy'),
      redis.config('GET', 'appendonly'),
      redis.config('GET', 'appendfsync')
    ]);
    const version = /^redis_version:(\d+)\.(\d+)/m.exec(info);
    if (
      !version ||
      Number(version[1]) < 6 ||
      (Number(version[1]) === 6 && Number(version[2]) < 2) ||
      policy[1] !== 'noeviction' ||
      appendonly[1] !== 'yes' ||
      !['always', 'everysec'].includes(appendfsync[1])
    )
      throw new Error('Unsupported queue configuration');
    return { version: `${version[1]}.${version[2]}`, appendfsync: appendfsync[1] };
  } catch {
    throw new AppError('Analysis queue is unavailable or not configured for durable jobs.', {
      statusCode: 503,
      code: 'QUEUE_UNAVAILABLE'
    });
  }
}

export function createQueueAvailability(
  config,
  createClient = (url) =>
    new Redis(url, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 1500,
      retryStrategy: () => null
    })
) {
  let connection;
  let checking;
  let verifiedAt = 0;
  return {
    async verify() {
      if (!connection) {
        connection = createClient(config.QUEUE_REDIS_URL);
        connection.on('error', () => {});
      }
      if (!checking && (connection.status !== 'ready' || Date.now() - verifiedAt >= 5000)) {
        checking = verifyQueueConfiguration(connection)
          .then(() => {
            verifiedAt = Date.now();
          })
          .finally(() => {
            checking = null;
          });
      }
      try {
        if (checking) await checking;
        await connection.ping();
      } catch {
        verifiedAt = 0;
        throw new AppError('Analysis queue is unavailable or not configured for durable jobs.', {
          statusCode: 503,
          code: 'QUEUE_UNAVAILABLE'
        });
      }
    },
    async close() {
      if (connection) connection.disconnect();
    }
  };
}
