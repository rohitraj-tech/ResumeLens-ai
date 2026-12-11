import { AppError } from '../../shared/errors/AppError.js';

const endpoint = 'https://www.arbeitnow.com/api/job-board-api';
const ttlMs = 15 * 60 * 1000;
// The provider includes full descriptions even though the UI never displays them.
const maxBytes = 8_000_000;
let cached;
let pending;

async function readFeed(fetcher) {
  const response = await fetcher(endpoint, {
    signal: AbortSignal.timeout(8000),
    redirect: 'error'
  });
  if (!response.ok || !response.body) throw new Error('Feed unavailable');
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error('Feed too large');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!Array.isArray(payload.data)) throw new Error('Invalid feed');
  return payload.data.slice(0, 100).flatMap((item) => {
    if (
      !item ||
      typeof item.title !== 'string' ||
      typeof item.company_name !== 'string' ||
      typeof item.url !== 'string'
    )
      return [];
    let url;
    try {
      url = new URL(item.url);
    } catch {
      return [];
    }
    if (url.protocol !== 'https:' || !['www.arbeitnow.com', 'arbeitnow.com'].includes(url.hostname))
      return [];
    const created = new Date(Number(item.created_at) * 1000);
    return [
      {
        title: item.title.slice(0, 200),
        company: item.company_name.slice(0, 160),
        url: url.href,
        location: typeof item.location === 'string' ? item.location.slice(0, 160) : '',
        remote: item.remote === true,
        tags: Array.isArray(item.tags)
          ? item.tags
              .filter((tag) => typeof tag === 'string')
              .slice(0, 12)
              .map((tag) => tag.slice(0, 80))
          : [],
        createdAt:
          item.created_at && Number.isFinite(created.getTime()) ? created.toISOString() : null
      }
    ];
  });
}

export async function getOpenings({ fetcher = fetch, now = Date.now() } = {}) {
  if (cached && now - cached.time < ttlMs) return cached.items;
  if (!pending) {
    pending = readFeed(fetcher)
      .then((items) => {
        cached = { items, time: Date.now() };
        return items;
      })
      .finally(() => {
        pending = null;
      });
  }
  try {
    return await pending;
  } catch {
    throw new AppError('Job listings are temporarily unavailable. Please try again later.', {
      statusCode: 503,
      code: 'JOB_FEED_UNAVAILABLE'
    });
  }
}

function containsSkill(text, skill) {
  return new RegExp(
    `(?<![a-z0-9])${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`,
    'i'
  ).test(text);
}
export function matchingSkills(resumeText, searchable) {
  const skills = [
    'react',
    'javascript',
    'typescript',
    'python',
    'node.js',
    'java',
    'sql',
    'mongodb',
    'design',
    'marketing',
    'sales',
    'finance'
  ];
  return skills.filter(
    (skill) => containsSkill(resumeText, skill) && containsSkill(searchable, skill)
  );
}
export function matchOpenings(items, { interest, resumeText = '', location }) {
  const terms = [...new Set(interest.toLowerCase().match(/[a-z0-9+#.]{2,}/g) || [])].slice(0, 8);
  /* Match only skills supported by both the resume text and the listing. */
  const matchResumeSkills = (text) => matchingSkills(resumeText, text);
  return items
    .filter((item) => {
      const inIndia = /\bindia\b/i.test(item.location);
      return location === 'remote'
        ? item.remote
        : location === 'india'
          ? inIndia
          : inIndia || item.remote;
    })
    .map((item) => {
      const searchable = `${item.title} ${item.tags.join(' ')}`.toLowerCase();
      const interestMatches = terms.filter((term) => searchable.includes(term));
      const skillMatches = matchResumeSkills(searchable);
      return { ...item, interestMatches, skillMatches };
    })
    .filter((item) => item.interestMatches.length > 0)
    .sort(
      (a, b) =>
        b.interestMatches.length * 2 +
        b.skillMatches.length -
        (a.interestMatches.length * 2 + a.skillMatches.length)
    )
    .slice(0, 20);
}
