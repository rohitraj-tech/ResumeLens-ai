import { runBenchmark, evaluateMock } from '../server/src/modules/lab/lab.service.js';

const count = Number(process.argv[2] ?? 20);
if (!Number.isInteger(count) || count < 1 || count > 100) {
  console.error('Usage: node scripts/benchmark-lab.js [samples-per-configuration: 1–100]');
  process.exitCode = 1;
} else {
  const report = await runBenchmark({ sampleCount: count });
  console.log(JSON.stringify({ ...report, evaluation: await evaluateMock() }, null, 2));
}
