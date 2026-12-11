// Summarize only aggregate data from a disposable local load-test database.
import mongoose from 'mongoose';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import Redis from 'ioredis';
import { Queue } from 'bullmq';

const uri = process.env.MONGODB_URI;
const url = new URL(uri);
if (
  process.env.NODE_ENV !== 'test' ||
  process.env.AI_PROVIDER !== 'mock' ||
  url.hostname !== '127.0.0.1' ||
  !url.pathname.startsWith('/resumelens_load_')
)
  throw new Error('Load outcomes require an isolated local mock test database.');
const since = new Date(process.env.LOAD_SCENARIO_START);
if (!Number.isFinite(since.getTime())) throw new Error('LOAD_SCENARIO_START is required.');
await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000, maxPoolSize: 2 });
const redis = new Redis(process.env.QUEUE_REDIS_URL, {
  maxRetriesPerRequest: 1,
  connectTimeout: 1500
});
redis.on('error', () => {});
const queue = new Queue(process.env.QUEUE_NAME || 'resume-analysis', { connection: redis });
try {
  const db = mongoose.connection.db;
  const drainStarted = Date.now();
  while (Date.now() - drainStarted < 30000) {
    const current = await db
      .collection('admissionledgers')
      .findOne({ _id: 'analysis-admission-v1' }, { projection: { pending: 1 } });
    if (!(current?.pending || []).some((item) => item.acceptedAt >= since)) break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  const [statuses, ledger, analyses, queueCounts, waits] = await Promise.all([
    db
      .collection('analysisjobs')
      .aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ])
      .toArray(),
    db
      .collection('admissionledgers')
      .findOne({ _id: 'analysis-admission-v1' }, { projection: { pending: 1 } }),
    db
      .collection('analyses')
      .countDocuments({ backgroundJobId: { $type: 'string' }, createdAt: { $gte: since } }),
    queue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed'),
    db
      .collection('aiexecutions')
      .aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $unwind: '$events' },
        { $match: { 'events.stage': 'queue_waiting' } },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            avgMs: { $avg: '$events.durationMs' },
            maxMs: { $max: '$events.durationMs' }
          }
        }
      ])
      .toArray()
  ]);
  let reconciliation = null;
  if (process.env.LOAD_ACCEPTED_LOG) {
    const root = path.resolve('tests/load/results');
    const log = path.resolve(process.env.LOAD_ACCEPTED_LOG);
    const relative = path.relative(root, log);
    if (relative.startsWith('..') || path.isAbsolute(relative) || !relative.endsWith('.err.log'))
      throw new Error('Invalid synthetic load log path.');
    const content = await readFile(log, 'utf8');
    const acceptedResponses = [...content.matchAll(/accepted_synthetic_job=([a-f\d-]{36})/gi)].map(
      (match) => match[1]
    );
    const unique = [...new Set(acceptedResponses)];
    if (unique.length > 20000) throw new Error('Too many synthetic job IDs to reconcile.');
    const [records, saved] = await Promise.all([
      db
        .collection('analysisjobs')
        .find({ _id: { $in: unique } }, { projection: { _id: 1, status: 1 } })
        .toArray(),
      db
        .collection('analyses')
        .find({ backgroundJobId: { $in: unique } }, { projection: { backgroundJobId: 1 } })
        .toArray()
    ]);
    const known = new Set(records.map((record) => record._id));
    for (const item of ledger?.pending || []) known.add(item.jobId);
    const savedIds = new Set(saved.map((item) => item.backgroundJobId));
    reconciliation = acceptedResponses.length
      ? {
          acceptedResponses: acceptedResponses.length,
          uniqueAcceptedJobs: unique.length,
          repeatedAcceptedIds: acceptedResponses.length - unique.length,
          unknownAcceptedJobs: unique.filter((id) => !known.has(id)).length,
          completedWithoutAnalysis: records.filter(
            (record) => record.status === 'completed' && !savedIds.has(record._id)
          ).length,
          duplicatePersistedAnalyses: saved.length - savedIds.size
        }
      : { status: 'not_collected' };
  }
  console.log(
    JSON.stringify(
      {
        since: since.toISOString(),
        drainWaitMs: Date.now() - drainStarted,
        statuses,
        pendingLedger: (ledger?.pending || []).filter((item) => item.acceptedAt >= since).length,
        persistedBackgroundAnalyses: analyses,
        queueCounts,
        firstAttemptQueueWait: waits[0] || null,
        reconciliation
      },
      null,
      2
    )
  );
} finally {
  await queue.close();
  await redis.quit();
  await mongoose.disconnect();
}
