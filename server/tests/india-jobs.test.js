import { describe, expect, it, vi } from 'vitest';
import { getIndiaJobs } from '../src/modules/opportunities/india-jobs.service.js';

describe('India public job feed', () => {
  it('coalesces identical searches, sends only search fields and validates result links', async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            hasMore: true,
            results: [
              {
                title: 'Engineer',
                company: 'Synthetic',
                city: 'Pune',
                type: 'full-time',
                url: 'https://www.cos.youth4work.com/example/jobs/1',
                skills: 'React',
                posted: '2026-01-01'
              },
              { title: 'Unsafe', company: 'Synthetic', url: 'https://evil.example/jobs/1' }
            ]
          }),
          { status: 200 }
        )
    );
    const query = {
      interest: 'react',
      city: 'Pune',
      type: 'full-time',
      page: 1,
      resumeId: 'not-sent'
    };
    const [first, second] = await Promise.all([
      getIndiaJobs(query, { fetcher }),
      getIndiaJobs(query, { fetcher })
    ]);
    expect(first).toEqual(second);
    expect(first.items).toHaveLength(1);
    expect(first.hasMore).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
      query: 'react',
      city: 'Pune',
      type: 'full-time',
      page: 1
    });
  });
  it('surfaces provider rate limits without inventing listings', async () => {
    const fetcher = vi.fn(async () => new Response('', { status: 429 }));
    await expect(
      getIndiaJobs({ interest: 'unique-rate-test', page: 1 }, { fetcher })
    ).rejects.toMatchObject({ code: 'JOB_FEED_RATE_LIMITED', statusCode: 429 });
  });
});
