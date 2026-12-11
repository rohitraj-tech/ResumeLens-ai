import { describe, expect, it } from 'vitest';
import { validateRewrite } from '../src/modules/improvements/rewrite.validation.js';
import { createMockProvider } from '../src/integrations/ai/mock.provider.js';

describe('conservative rewriting', () => {
  it('allows formatting without changing substantive content', async () => {
    const original = 'Built React software';
    const output = await createMockProvider().rewrite({ bullet: original });
    expect(validateRewrite(original, JSON.parse(output.text).suggestion)).toBe(
      'Built React software.'
    );
  });
  it('rejects invented metrics, skills, changed negations and removed attribution', () => {
    for (const [original, suggestion] of [
      ['Built React software', 'Built React software for 500 users'],
      ['Built React software', 'Built Python software'],
      ['Did not manage a team', 'Did manage a team'],
      ['Assisted building a service', 'Built a service'],
      ['Developed C++ services', 'Developed C# services'],
      ['Managed $100 budget', 'Managed 100 budget']
    ])
      expect(() => validateRewrite(original, suggestion)).toThrow(/unsupported content/i);
  });
});
