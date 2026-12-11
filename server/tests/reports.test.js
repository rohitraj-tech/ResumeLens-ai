import { describe, it, expect } from 'vitest';
import { csvCell, skillGapCsv, analysisPdf } from '../src/modules/reports/reports.service.js';

describe('analysis reports', () => {
  const analysis = {
    createdAt: new Date('2026-01-01T00:00:00Z'),
    jobTitle: 'Engineer',
    company: 'Example',
    provider: 'mock',
    scoring: { total: 42 },
    result: {
      requirements: [{ skill: '=HYPERLINK("x")', importance: 'required', match: 'missing' }],
      recommendations: []
    }
  };
  it('escapes CSV fields and blocks leading spreadsheet formulas', () => {
    expect(csvCell('  =1+1')).toBe('"\'  =1+1"');
    expect(csvCell('"hello"')).toBe('"""hello"""');
    expect(skillGapCsv(analysis)).toContain("'=HYPERLINK");
  });
  it('generates a complete PDF document', async () => {
    const chunks = [];
    const pdf = analysisPdf(analysis);
    for await (const chunk of pdf) chunks.push(chunk);
    const data = Buffer.concat(chunks);
    expect(data.subarray(0, 5).toString()).toBe('%PDF-');
    expect(data.subarray(-32).toString()).toContain('%%EOF');
  });
});
