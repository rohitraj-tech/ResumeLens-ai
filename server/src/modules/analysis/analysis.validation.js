import { AppError } from '../../shared/errors/AppError.js';
import { outputSchema } from './analysis.schema.js';
import { requirementImportance } from '../../shared/requirement-context.js';

const aliases = new Map([
  ['js', 'javascript'],
  ['javascript', 'javascript'],
  ['node', 'node.js'],
  ['nodejs', 'node.js'],
  ['node.js', 'node.js'],
  ['reactjs', 'react'],
  ['react.js', 'react'],
  ['react', 'react'],
  ['ts', 'typescript'],
  ['typescript', 'typescript'],
  ['postgres', 'postgresql'],
  ['postgresql', 'postgresql']
]);
export function normalizeSkill(value) {
  const name = value.normalize('NFKC').trim().toLowerCase();
  return aliases.get(name) || name;
}
function containsSkill(text, skill) {
  const canonical = normalizeSkill(skill);
  const candidates = [
    skill,
    ...[...aliases.entries()].filter(([, target]) => target === canonical).map(([alias]) => alias)
  ];
  return candidates.some((candidate) =>
    new RegExp(
      `(^|[^\\p{L}\\p{N}])${candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}\\p{N}])`,
      'iu'
    ).test(text)
  );
}
export function redactContact(text) {
  return text.replace(
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|https?:\/\/[^\s]+|(?:\+?\d[\d ()-]{7,}\d)/gi,
    (match) => ' '.repeat(match.length)
  );
}
function locate(text, quote) {
  const start = text.indexOf(quote);
  return start < 0 ? null : { quote, start, end: start + quote.length };
}
export function validateAnalysis(raw, { resumeText, jobText, sentResume, sentJob, maxBytes }) {
  if (Buffer.byteLength(raw, 'utf8') > maxBytes)
    throw new AppError('AI response exceeded the allowed size.', {
      statusCode: 502,
      code: 'AI_INVALID_OUTPUT'
    });
  let parsed;
  try {
    parsed = outputSchema.parse(JSON.parse(raw));
  } catch {
    throw new AppError('AI returned an invalid response. Please retry.', {
      statusCode: 502,
      code: 'AI_INVALID_OUTPUT'
    });
  }
  const warnings = [];
  const resumeSkills = parsed.resumeSkills.flatMap((item) => {
    const evidence = locate(sentResume, item.quote);
    if (!evidence || !locate(resumeText, item.quote) || !containsSkill(item.quote, item.skill)) {
      warnings.push('An unsupported skill claim was removed.');
      return [];
    }
    return [{ skill: item.skill, normalizedSkill: normalizeSkill(item.skill), evidence }];
  });
  const requirements = parsed.requirements.flatMap((item) => {
    const jobEvidence = locate(sentJob, item.jobQuote);
    if (
      !jobEvidence ||
      !locate(jobText, item.jobQuote) ||
      !containsSkill(item.jobQuote, item.skill)
    ) {
      warnings.push('A requirement without a matching job quotation was removed.');
      return [];
    }
    const evidence = item.resumeQuote ? locate(sentResume, item.resumeQuote) : null;
    let match = item.match;
    let importance = item.importance;
    if (
      importance !== 'uncertain' &&
      requirementImportance(sentJob, jobEvidence.start) !== importance
    ) {
      importance = 'uncertain';
      warnings.push('A requirement priority without explicit wording was marked uncertain.');
    }
    if (match === 'missing' && containsSkill(sentResume, item.skill)) {
      match = 'uncertain';
      warnings.push(
        'A missing classification conflicted with resume text and was marked uncertain.'
      );
    }
    if (
      ['direct', 'related'].includes(match) &&
      (!evidence ||
        !locate(resumeText, item.resumeQuote) ||
        (match === 'direct' && !containsSkill(item.resumeQuote, item.skill)))
    ) {
      match = 'uncertain';
      warnings.push('A match with unverifiable resume evidence was marked uncertain.');
    }
    return [
      {
        skill: item.skill,
        normalizedSkill: normalizeSkill(item.skill),
        importance,
        jobEvidence,
        match,
        evidence: evidence && locate(resumeText, item.resumeQuote) ? evidence : null
      }
    ];
  });
  const experience = parsed.experience.flatMap((item) => {
    const evidence = locate(sentResume, item.quote);
    if (!evidence || !locate(resumeText, item.quote)) {
      warnings.push('An unsupported experience claim was removed.');
      return [];
    }
    return [{ evidence, relevance: 'Potential relevance requires human review.' }];
  });
  const recommendations = requirements
    .filter((item) => ['missing', 'uncertain'].includes(item.match))
    .map((item) => ({
      priority: item.importance === 'required' ? 'high' : 'medium',
      text: `Review ${item.skill} against the job requirement; include it only if supported by your actual experience.`
    }));
  const supportedClaimQuotes = parsed.unsupportedClaims.filter(
    (item) => locate(sentResume, item.claim) && locate(resumeText, item.claim)
  );
  const unsupportedClaims = supportedClaimQuotes.map((item) => ({
    claim: item.claim,
    reason: 'Review whether this claim is supported by reliable evidence.'
  }));
  if (supportedClaimQuotes.length < parsed.unsupportedClaims.length)
    warnings.push('An unsupported claim without a resume quotation was removed.');
  return {
    resumeSkills,
    requirements,
    experience,
    unsupportedClaims,
    recommendations,
    warnings: [...new Set(warnings)],
    evidenceNotice:
      'A verified quotation confirms only that text appears in the resume; it does not prove professional ability or factual accuracy.'
  };
}
