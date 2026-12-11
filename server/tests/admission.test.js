import { describe, expect, it, vi } from 'vitest';
import { reserveAdmission, releaseAdmission } from '../src/integrations/queue/admission.js';

describe('queue admission interface', () => {
  it('passes scope and limits to the atomic reservation script', async () => {
    const redis = { eval: vi.fn().mockResolvedValue(['reserved', 'job-1']) };
    expect(
      await reserveAdmission(redis, {
        owner: 'owner',
        fingerprint: 'hash',
        jobId: 'job-1',
        userLimit: 3,
        globalLimit: 100,
        now: 1
      })
    ).toEqual({ status: 'reserved', jobId: 'job-1' });
    expect(redis.eval).toHaveBeenCalledWith(
      expect.any(String),
      3,
      expect.any(String),
      expect.stringContaining('owner'),
      expect.any(String),
      'hash',
      'job-1',
      1,
      100,
      3
    );
  });
  it('exposes duplicate reservations and idempotent release', async () => {
    const redis = {
      eval: vi.fn().mockResolvedValueOnce(['duplicate', 'job-1']).mockResolvedValueOnce(0)
    };
    expect(
      (
        await reserveAdmission(redis, {
          owner: 'owner',
          fingerprint: 'hash',
          jobId: 'job-2',
          userLimit: 3,
          globalLimit: 100
        })
      ).jobId
    ).toBe('job-1');
    expect(
      await releaseAdmission(redis, { owner: 'owner', fingerprint: 'hash', jobId: 'job-2' })
    ).toBe(false);
  });
});
