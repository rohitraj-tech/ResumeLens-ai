import { afterEach, describe, expect, it, vi } from 'vitest';
import { getJson } from './http';

describe('getJson', () => {
  afterEach(() => vi.restoreAllMocks());

  it('returns parsed data from the API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'ready' }) })
    );

    await expect(getJson('/readiness')).resolves.toEqual({ status: 'ready' });
    expect(fetch).toHaveBeenCalledWith('/api/v1/readiness', {
      headers: { Accept: 'application/json' }
    });
  });

  it('surfaces the API error message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({ error: { message: 'Database unavailable.' } })
      })
    );

    await expect(getJson('/readiness')).rejects.toThrow('Database unavailable.');
  });
});
