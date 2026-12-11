import { normalizeSkill } from './analysis.validation.js';

export const SCORING_VERSION = 'match-v1';
export const DEFAULT_WEIGHTS = Object.freeze({
  required: 0.4,
  experience: 0.25,
  preferred: 0.15,
  clarity: 0.1,
  terminology: 0.1
});
const headings = {
  experience: /^(experience|work experience|employment)\s*:?$/i,
  projects: /^projects\s*:?$/i,
  skills: /^(skills|technical skills)\s*:?$/i,
  education: /^education\s*:?$/i,
  other: /^(summary|profile|objective|certifications|awards|volunteer experience)\s*:?$/i
};
const stopwords = new Set(
  'about above after again against also and are because been before being between both could from have into just more most other over some such than that their them these they this those through under very what when where which while with will would your years year experience skills required preferred must work working ability strong knowledge including using role team'.split(
    ' '
  )
);
const round = (value) => Math.round(value * 100) / 100;
const tokens = (text) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(
    (word) => word.length >= 4 && !stopwords.has(word)
  );
function sectionSpans(text) {
  let offset = 0;
  const found = [];
  for (const line of text.split('\n')) {
    const name = Object.keys(headings).find((key) => headings[key].test(line.trim()));
    if (name) found.push({ name, start: offset });
    offset += line.length + 1;
  }
  return found.map((section, i) => ({ ...section, end: found[i + 1]?.start ?? text.length }));
}
function validEvidence(evidence, text, flagged) {
  return Boolean(
    evidence &&
    Number.isInteger(evidence.start) &&
    Number.isInteger(evidence.end) &&
    evidence.start >= 0 &&
    evidence.end > evidence.start &&
    evidence.end <= text.length &&
    text.slice(evidence.start, evidence.end) === evidence.quote &&
    !flagged.some((claim) => {
      if (!claim) return false;
      let start = text.indexOf(claim);
      while (start !== -1) {
        if (start < evidence.end && start + claim.length > evidence.start) return true;
        start = text.indexOf(claim, start + 1);
      }
      return false;
    })
  );
}
function deduplicateRequirements(requirements, resumeText, jobText, flagged) {
  const grouped = new Map();
  const rank = { required: 2, preferred: 1, uncertain: 0 };
  for (const item of requirements || []) {
    const key = normalizeSkill(item.normalizedSkill || item.skill || '');
    if (!key || !validEvidence(item.jobEvidence, jobText, [])) continue;
    const evidence = validEvidence(item.evidence, resumeText, flagged);
    const credit =
      evidence && item.match === 'direct' ? 1 : evidence && item.match === 'related' ? 0.5 : 0;
    const prior = grouped.get(key);
    if (!prior) grouped.set(key, { skill: key, importance: item.importance, credit });
    else {
      prior.credit = Math.min(prior.credit, credit);
      if ((rank[item.importance] ?? 0) > (rank[prior.importance] ?? 0))
        prior.importance = item.importance;
    }
  }
  return [...grouped.values()].sort((a, b) => a.skill.localeCompare(b.skill, 'en'));
}
function coverage(items, importance) {
  const subset = items.filter((item) => item.importance === importance);
  return subset.length
    ? {
        value: (100 * subset.reduce((sum, item) => sum + item.credit, 0)) / subset.length,
        count: subset.length
      }
    : { value: null, count: 0 };
}
function maskFlaggedClaims(text, claims) {
  const characters = text.split('');
  for (const claim of claims) {
    let start = text.indexOf(claim);
    while (start !== -1) {
      characters.fill(' ', start, start + claim.length);
      start = text.indexOf(claim, start + 1);
    }
  }
  return characters.join('');
}
export function calculateScore({ result, resumeText, jobText, weights = DEFAULT_WEIGHTS }) {
  const keys = Object.keys(DEFAULT_WEIGHTS);
  if (
    keys.some((key) => !Number.isFinite(weights[key]) || weights[key] < 0) ||
    Math.abs(keys.reduce((sum, key) => sum + weights[key], 0) - 1) > 0.000001
  )
    throw new Error('Scoring weights must be non-negative and sum to 1.');
  const flagged = (result.unsupportedClaims || []).map((item) => item.claim).filter(Boolean);
  const requirements = deduplicateRequirements(result.requirements, resumeText, jobText, flagged);
  const required = coverage(requirements, 'required');
  const preferred = coverage(requirements, 'preferred');
  const spans = sectionSpans(resumeText);
  const relevantSpans = spans.filter((section) =>
    ['experience', 'projects'].includes(section.name)
  );
  const uniqueQuotes = new Set(
    (result.experience || [])
      .map((item) => item.evidence)
      .filter(
        (evidence) =>
          validEvidence(evidence, resumeText, flagged) &&
          relevantSpans.some(
            (section) => evidence.start >= section.start && evidence.end <= section.end
          )
      )
      .map((evidence) => evidence.quote.trim().toLowerCase())
  );
  const experience = relevantSpans.length ? Math.min(uniqueQuotes.size / 3, 1) * 100 : null;
  const groups = new Set(
    spans.filter((section) => section.name !== 'other').map((section) => section.name)
  );
  let clarity = (groups.size / 4) * 100;
  const resumeTokens = tokens(maskFlaggedClaims(resumeText, flagged));
  const frequencies = new Map();
  for (const token of resumeTokens) frequencies.set(token, (frequencies.get(token) || 0) + 1);
  const keywordStuffing =
    resumeTokens.length >= 20 &&
    [...frequencies.values()].some((count) => count / resumeTokens.length > 0.3);
  if (keywordStuffing) clarity = Math.min(clarity, 50);
  const jobTerms = [...new Set(tokens(jobText))].sort().slice(0, 50);
  const resumeTerms = new Set(resumeTokens);
  const matchedTerms = jobTerms.filter((term) => resumeTerms.has(term));
  const terminology = jobTerms.length ? (100 * matchedTerms.length) / jobTerms.length : null;
  const values = {
    required: required.value,
    experience,
    preferred: preferred.value,
    clarity,
    terminology
  };
  const activeWeight = keys
    .filter((key) => values[key] !== null)
    .reduce((sum, key) => sum + weights[key], 0);
  const eligible = required.count + preferred.count > 0 && activeWeight > 0;
  const total = eligible
    ? round(
        keys.reduce(
          (sum, key) => sum + (values[key] === null ? 0 : values[key] * weights[key]),
          0
        ) / activeWeight
      )
    : null;
  const components = Object.fromEntries(
    keys.map((key) => [
      key,
      {
        value: values[key] === null ? null : round(values[key]),
        weight: weights[key],
        effectiveWeight:
          values[key] === null || !eligible ? 0 : round((weights[key] / activeWeight) * 100)
      }
    ])
  );
  return {
    version: SCORING_VERSION,
    total,
    components,
    requiredCount: required.count,
    preferredCount: preferred.count,
    requirements,
    experienceEvidenceCount: uniqueQuotes.size,
    matchedTerms: matchedTerms.length,
    jobTerms: jobTerms.length,
    keywordStuffing,
    unavailableReason: eligible
      ? null
      : required.count + preferred.count === 0
        ? 'No verified required or preferred skill requirements were identified.'
        : 'No available component has a positive scoring weight.'
  };
}
