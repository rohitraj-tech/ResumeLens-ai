import { describe, it, expect } from 'vitest';
import { evaluateMock, percentile, runBenchmark } from '../src/modules/lab/lab.service.js';

describe('synthetic engineering lab', () => {
  it('measures actual provider calls and separate cache cases', async () => {
    const { results } = await runBenchmark({ sampleCount: 5 });
    expect(results.map((row) => row.providerCalls)).toEqual([10, 10, 5, 5]);
    expect(results.map((row) => [row.cacheHits, row.cacheMisses])).toEqual([
      [0, 5],
      [5, 0],
      [0, 5],
      [5, 0]
    ]);
    expect(
      results.every(
        (row) =>
          row.validationFailures === 0 &&
          row.inputTokens === null &&
          row.queueWaitMs === null &&
          row.p95Ms === null
      )
    ).toBe(true);
  });
  it('stops work when cancellation is requested', async () => {
    expect(await runBenchmark({ sampleCount: 5, isCancelled: () => true })).toEqual({
      cancelled: true,
      results: []
    });
  });
  it('reports nearest-rank percentiles and unavailable empty input', () => {
    expect(percentile([], 95)).toBeNull();
    expect(percentile([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(percentile([5, 1, 3, 2, 4], 95)).toBe(5);
  });
  it('checks synthetic matching and rejects malformed and unsupported evidence', async () => {
    const result = await evaluateMock();
    expect(result).toMatchObject({
      truePositive: 4,
      falsePositive: 0,
      falseNegative: 0,
      evidenceVerified: 4,
      evidenceTotal: 4,
      malformedRejected: true,
      unsupportedEvidenceRejected: true
    });
  });
});
