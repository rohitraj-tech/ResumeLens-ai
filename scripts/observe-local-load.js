// Aggregate-only observations for the disposable local load-test database.
import { appendFile } from 'node:fs/promises';
import mongoose from 'mongoose';

const uri = process.env.LOAD_OBSERVER_URI || 'mongodb://127.0.0.1:27029/resumelens_load_audit';
const parsed = new URL(uri);
if (parsed.hostname !== '127.0.0.1' || !parsed.pathname.startsWith('/resumelens_load_'))
  throw new Error('Observer requires a local synthetic load database.');
await mongoose.connect(uri, { serverSelectionTimeoutMS: 2000, maxPoolSize: 2 });
const target = new URL('../tests/load/results/target.jobs.jsonl', import.meta.url);
try {
  for (let i = 0; i < 100; i++) {
    const db = mongoose.connection.db;
    const [statuses, ledger, analyses, waits] = await Promise.all([
      db
        .collection('analysisjobs')
        .aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }])
        .toArray(),
      db
        .collection('admissionledgers')
        .findOne({ _id: 'analysis-admission-v1' }, { projection: { pending: 1 } }),
      db.collection('analyses').countDocuments({ backgroundJobId: { $type: 'string' } }),
      db
        .collection('aiexecutions')
        .aggregate([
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
    await appendFile(
      target,
      JSON.stringify({
        time: new Date().toISOString(),
        statuses,
        pending: ledger?.pending?.length || 0,
        backgroundAnalyses: analyses,
        queueWait: waits[0] || null
      }) + '\n'
    );
    await new Promise((resolve) => setTimeout(resolve, 15000));
  }
} catch {
  console.log('Load observer stopped when the disposable database became unavailable.');
} finally {
  await mongoose.disconnect();
}
