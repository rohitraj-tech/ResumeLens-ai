import { describe, expect, it, vi } from 'vitest';
import { createMockProvider } from '../src/integrations/ai/mock.provider.js';
import { executeAnalysisStrategy } from '../src/integrations/ai/analysis-strategy.js';

describe('application-level grouping strategies', () => {
  it('produces the same mock result with one grouped call or two sequential calls', async () => {
    const provider = createMockProvider();
    const input = {
      provider,
      resume: 'Built React and JavaScript tools.',
      job: 'Required React and JavaScript',
      invoke: (adapter, data) => adapter.generate(data)
    };
    const grouped = await executeAnalysisStrategy({ ...input, strategy: 'grouped' });
    const sequential = await executeAnalysisStrategy({ ...input, strategy: 'sequential' });
    expect(JSON.parse(grouped.text)).toEqual(JSON.parse(sequential.text));
    expect(grouped.metrics.providerCalls).toBe(1);
    expect(sequential.metrics.providerCalls).toBe(2);
    expect(grouped.metrics.calls[0].usage).toBeNull();
  });
  it('rejects malformed structured responses', async () => {
    const onValidation = vi.fn();
    await expect(
      executeAnalysisStrategy({
        provider: {},
        strategy: 'grouped',
        resume: '',
        job: '',
        invoke: async () => ({ text: 'not json' }),
        onValidation
      })
    ).rejects.toMatchObject({ code: 'AI_INVALID_OUTPUT' });
    expect(onValidation).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed', durationMs: expect.any(Number) })
    );
  });
});
