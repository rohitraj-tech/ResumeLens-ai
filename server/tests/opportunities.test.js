import { describe, expect, it, vi } from 'vitest';
import { getOpenings, matchOpenings } from '../src/modules/opportunities/opportunities.service.js';
import express from 'express';
import request from 'supertest';
import { createOpportunitiesRouter } from '../src/modules/opportunities/opportunities.routes.js';
import { Resume } from '../src/modules/documents/document.models.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

describe('job opportunities', () => {
  it('fetches once without personal details, validates links and coalesces requests', async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [
              {
                title: 'React Developer',
                company_name: 'Example',
                url: 'https://www.arbeitnow.com/jobs/example',
                location: 'India',
                remote: true,
                tags: ['React'],
                created_at: 1
              },
              {
                title: 'Unsafe',
                company_name: 'Bad',
                url: 'https://example.test/steal',
                remote: true
              },
              null
            ]
          }),
          { status: 200 }
        )
    );
    const [first, second] = await Promise.all([getOpenings({ fetcher }), getOpenings({ fetcher })]);
    expect(first).toHaveLength(1);
    expect(second).toEqual(first);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe('https://www.arbeitnow.com/api/job-board-api');
  });
  it('filters role and location and only reports skills actually found in resume text', () => {
    const items = [
      { title: 'React Developer', tags: ['JavaScript'], location: 'Berlin', remote: true },
      { title: 'Python Developer', tags: ['Python'], location: 'India', remote: false },
      { title: 'React Developer', tags: ['React'], location: 'Berlin', remote: false }
    ];
    const result = matchOpenings(items, {
      interest: 'React',
      resumeText: 'I know React',
      location: 'india_remote'
    });
    expect(result).toHaveLength(1);
    expect(result[0].skillMatches).toEqual(['react']);
    expect(matchOpenings(items, { interest: 'React', location: 'india' })).toEqual([]);
  });
  it('requires authentication and scopes resume lookup to the signed-in owner', async () => {
    const app = express();
    app.use(createOpportunitiesRouter({ config: {} }));
    app.use(errorHandler({ error: vi.fn(), warn: vi.fn() }));
    expect((await request(app).get('/opportunities?interest=react')).status).toBe(401);

    const owner = 'aaaaaaaaaaaaaaaaaaaaaaaa';
    const resumeId = 'bbbbbbbbbbbbbbbbbbbbbbbb';
    const find = vi
      .spyOn(Resume, 'findOne')
      .mockReturnValue({ select: () => ({ lean: async () => null }) });
    const authenticated = express();
    authenticated.use((req, _res, next) => {
      req.auth = { user: { id: owner }, sessionId: 'session' };
      next();
    });
    authenticated.use(createOpportunitiesRouter({ config: {} }));
    authenticated.use(errorHandler({ error: vi.fn(), warn: vi.fn() }));
    const response = await request(authenticated).get(
      `/opportunities?interest=react&resumeId=${resumeId}`
    );
    expect(response.status).toBe(404);
    expect(find).toHaveBeenCalledWith({ _id: resumeId, owner, deleting: false });
    const indiaResponse = await request(authenticated).get(
      `/opportunities/india?interest=react&resumeId=${resumeId}`
    );
    expect(indiaResponse.status).toBe(404);
    expect(find).toHaveBeenCalledWith({ _id: resumeId, owner, deleting: false });
    find.mockRestore();
  });
});
