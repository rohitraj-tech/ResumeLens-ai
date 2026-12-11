import { requirementImportance } from '../../shared/requirement-context.js';

const skills = [
  ['JavaScript', /\b(?:javascript|js)\b/i],
  ['TypeScript', /\b(?:typescript|ts)\b/i],
  ['React', /\breact(?:\.js|js)?\b/i],
  ['Node.js', /\bnode(?:\.js|js)?\b/i],
  ['MongoDB', /\bmongodb\b/i],
  ['Python', /\bpython\b/i],
  ['SQL', /\bsql\b/i],
  ['HTML', /\bhtml(?:5)?\b/i],
  ['CSS', /\bcss(?:3)?\b/i],
  ['Java', /\bjava\b/i],
  ['C++', /(?<![\w+])c\+\+(?![\w+])/i],
  ['Docker', /\bdocker\b/i],
  ['Git', /\bgit\b/i],
  ['AWS', /\b(?:aws|amazon web services)\b/i]
];

export function createMockProvider() {
  return {
    name: 'mock',
    model: 'deterministic-demo-v2',
    async rewrite({ bullet }) {
      const suggestion = bullet
        .trim()
        .replace(/[ \t]+/g, ' ')
        .replace(/[.!?]?$/, '.');
      return { text: JSON.stringify({ suggestion }), usage: null };
    },
    async generate({ resume, job, task = 'grouped' }) {
      const resumeSkills = skills.flatMap(([skill, pattern]) => {
        const match = resume.match(pattern);
        return match ? [{ skill, quote: match[0] }] : [];
      });
      const requirements = skills.flatMap(([skill, pattern]) => {
        const match = job.match(pattern);
        if (!match) return [];
        const resumeMatch = resume.match(pattern);
        return [
          {
            skill,
            importance: requirementImportance(job, match.index),
            jobQuote: match[0],
            match: resumeMatch ? 'direct' : 'missing',
            resumeQuote: resumeMatch?.[0] || ''
          }
        ];
      });
      return {
        text: JSON.stringify({
          resumeSkills: task === 'requirements' ? [] : resumeSkills,
          requirements: task === 'resume' ? [] : requirements,
          experience: [],
          unsupportedClaims: []
        }),
        usage: null
      };
    }
  };
}
