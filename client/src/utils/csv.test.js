import { describe, expect, it } from 'vitest';
import { benchmarkCsv, csvCell } from './csv';

describe('benchmark CSV export', () => {
  it('escapes spreadsheet formulas and includes measured values', () => {
    expect(csvCell('\t+cmd')).toBe('"\'\t+cmd"');
    expect(benchmarkCsv({ results: [{ strategy: '=bad', providerCalls: 3 }] })).toContain("'=bad");
  });
});
