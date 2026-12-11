import { AppError } from '../../shared/errors/AppError.js';

const endpoint = 'https://mcp.youth4work.com/api/v1/public/tools/search_jobs';
const entries = new Map();
const inflight = new Map();
let recent = [];

function unavailable(statusCode = 503) {
  return new AppError('India job listings are temporarily unavailable. Please retry later.', {
    statusCode,
    code: statusCode === 429 ? 'JOB_FEED_RATE_LIMITED' : 'JOB_FEED_UNAVAILABLE'
  });
}
export async function getIndiaJobs(
  { interest, city, type, page },
  { fetcher = fetch, now = Date.now() } = {}
) {
  const query = { query: interest, ...(city ? { city } : {}), ...(type ? { type } : {}), page };
  const key = JSON.stringify(query);
  const existing = entries.get(key);
  if (existing && existing.expires > now) return existing.value;
  if (inflight.has(key)) return inflight.get(key);
  recent = recent.filter((time) => now - time < 60000);
  if (recent.length >= 30) throw unavailable(429);
  recent.push(now);
  const request = (async () => {
    try {
      const response = await fetcher(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(query),
        signal: AbortSignal.timeout(8000),
        redirect: 'error'
      });
      if (response.status === 429) throw unavailable(429);
      if (!response.ok || !response.body) throw unavailable();
      const reader = response.body.getReader();
      const chunks = [];
      let size = 0;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 1_000_000) throw unavailable();
          chunks.push(value);
        }
      } finally {
        await reader.cancel().catch(() => {});
      }
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!Array.isArray(payload.results)) throw unavailable();
      const items = payload.results.slice(0, 20).flatMap((item) => {
        if (
          !item ||
          typeof item.title !== 'string' ||
          typeof item.company !== 'string' ||
          typeof item.url !== 'string'
        )
          return [];
        let url;
        try {
          url = new URL(item.url);
        } catch {
          return [];
        }
        if (
          url.protocol !== 'https:' ||
          !['www.cos.youth4work.com', 'cos.youth4work.com', 'www.youth4work.com'].includes(
            url.hostname
          )
        )
          return [];
        const safe = (value, limit = 160) =>
          typeof value === 'string' ? value.slice(0, limit) : '';
        return [
          {
            title: safe(item.title, 200),
            company: safe(item.company),
            location: safe(item.city),
            type: safe(item.type, 80),
            experience: safe(item.experienceYears, 80),
            salary: safe(item.salaryLakhsPerYear, 80),
            posted: safe(item.posted, 30),
            skills: safe(item.skills, 1000),
            url: url.href
          }
        ];
      });
      const value = { items, page, hasMore: payload.hasMore === true && page < 50 };
      if (entries.size >= 100) entries.delete(entries.keys().next().value);
      entries.set(key, { value, expires: Date.now() + 60000 });
      return value;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw unavailable();
    }
  })();
  inflight.set(key, request);
  try {
    return await request;
  } finally {
    inflight.delete(key);
  }
}
