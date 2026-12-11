import { describe, expect, it, vi } from 'vitest';
import { findOwnedJob } from '../src/modules/analysis/job-query.service.js';

describe('owner-scoped job status', () => {
  it('rechecks a terminal job if dispatch and outbox cleanup race the first lookup', async () => {
    const findRecord = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ _id: 'job', status: 'completed' });
    const result = await findOwnedJob({
      id: 'job',
      owner: 'owner',
      findRecord,
      listPending: async () => []
    });
    expect(result.status).toBe('completed');
    expect(findRecord).toHaveBeenCalledTimes(2);
    expect(findRecord).toHaveBeenNthCalledWith(2, 'job', 'owner');
  });
  it('does not reveal another owner’s pending entry', async () => {
    const result = await findOwnedJob({
      id: 'job',
      owner: 'owner',
      findRecord: async () => null,
      listPending: async () => [{ owner: 'other', jobId: 'job' }]
    });
    expect(result).toBeNull();
  });
});
