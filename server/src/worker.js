import Redis from 'ioredis';
import { Worker } from 'bullmq';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { loadConfig } from './config/env.js';
import { createLogger } from './config/logger.js';
import {
  createQueueConnection,
  verifyQueueConfiguration
} from './integrations/queue/queue-connection.js';
import { reconcileAdmissions } from './integrations/queue/outbox-reconciliation.js';
import { processAnalysisJob } from './integrations/queue/analysis-processor.js';
import { Analysis } from './modules/analysis/analysis.models.js';

const config = loadConfig();
const logger = createLogger(config);
await connectDatabase({
  mongoUri: config.MONGODB_URI,
  logger,
  maxPoolSize: config.MONGODB_POOL_MAX
});
// A worker must not process jobs until the idempotency index exists.
await Analysis.init();
const queueService = createQueueConnection(config);
await verifyQueueConfiguration(queueService.connection);
const connection = new Redis(config.QUEUE_REDIS_URL, { maxRetriesPerRequest: null });
connection.on('error', () => {});
const worker = new Worker(
  config.QUEUE_NAME,
  (job) =>
    processAnalysisJob({
      jobId: job.data.jobId,
      attemptsMade: job.attemptsMade,
      maxAttempts: job.opts.attempts || 1,
      config
    }),
  { connection, concurrency: config.WORKER_CONCURRENCY }
);
worker.on('error', () => logger.warn('Analysis worker connection error'));
let running = false;
async function reconcile() {
  if (running) return;
  running = true;
  try {
    const result = await reconcileAdmissions({
      queue: queueService.queue,
      retries: config.JOB_TRANSIENT_RETRIES
    });
    if (result.deferred)
      logger.warn(
        { deferred: result.deferred },
        'Some analysis outbox entries require retry or recovery'
      );
  } catch {
    logger.warn('Analysis outbox reconciliation failed');
  } finally {
    running = false;
  }
}
await worker.waitUntilReady();
await reconcile();
const timer = setInterval(() => void reconcile(), 5000);
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  await worker.close();
  while (running) await new Promise((resolve) => setTimeout(resolve, 25));
  await queueService.close();
  await connection.quit();
  await disconnectDatabase();
  process.exit(0);
}
function requestShutdown() {
  void shutdown().catch(() => {
    logger.error('Worker shutdown failed');
    process.exit(1);
  });
}
process.on('SIGTERM', requestShutdown);
process.on('SIGINT', requestShutdown);
logger.info('Analysis worker ready');
