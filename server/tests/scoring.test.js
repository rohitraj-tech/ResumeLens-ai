import { describe, expect, it } from 'vitest';
import { calculateScore, DEFAULT_WEIGHTS } from '../src/modules/analysis/scoring.js';

const resumeText =
  'SKILLS\nJavaScript React\nEXPERIENCE\nBuilt JavaScript app.\nEDUCATION\nSynthetic school\nPROJECTS\nCreated React interface.';
const jobText = 'Required JavaScript\nPreferred React\nBuild JavaScript interface.';
const quote = (text, part) => ({
  quote: part,
  start: text.indexOf(part),
  end: text.indexOf(part) + part.length
});
const req = (skill, importance, match, resumeQuote, jobQuote = skill) => ({
  skill,
  normalizedSkill: skill,
  importance,
  match,
  evidence: resumeQuote ? quote(resumeText, resumeQuote) : null,
  jobEvidence: quote(jobText, jobQuote)
});
const input = {
  resumeText,
  jobText,
  result: {
    requirements: [
      req('JavaScript', 'required', 'direct', 'JavaScript'),
      req('React', 'preferred', 'related', 'React')
    ],
    experience: [
      { evidence: quote(resumeText, 'Built JavaScript app.') },
      { evidence: quote(resumeText, 'Created React interface.') }
    ],
    unsupportedClaims: []
  }
};
describe('deterministic match scoring', () => {
  it('uses reproducible weighted components and verified evidence', () => {
    const a = calculateScore(input);
    const b = calculateScore(input);
    expect(a).toEqual(b);
    expect(a.version).toBe('match-v1');
    expect(a.components.required.value).toBe(100);
    expect(a.components.preferred.value).toBe(50);
    expect(a.components.experience.value).toBe(66.67);
    expect(a.components.clarity.value).toBe(100);
    expect(a.total).toBeGreaterThanOrEqual(0);
    expect(a.total).toBeLessThanOrEqual(100);
  });
  it('deduplicates aliases conservatively and ignores repeated evidence', () => {
    const duplicate = {
      ...req('JS', 'required', 'missing', null, 'JavaScript'),
      normalizedSkill: 'js'
    };
    const scored = calculateScore({
      ...input,
      result: {
        ...input.result,
        requirements: [...input.result.requirements, duplicate],
        experience: [...input.result.experience, input.result.experience[0]]
      }
    });
    expect(scored.requiredCount).toBe(1);
    expect(scored.components.required.value).toBe(0);
    expect(scored.experienceEvidenceCount).toBe(2);
  });
  it('does not score forged offsets or unsupported claims', () => {
    const result = {
      ...input.result,
      requirements: [
        { ...input.result.requirements[0], evidence: { quote: 'JavaScript', start: 0, end: 10 } }
      ],
      unsupportedClaims: [{ claim: 'Built JavaScript app.' }]
    };
    const score = calculateScore({ ...input, result });
    expect(score.components.required.value).toBe(0);
    expect(score.experienceEvidenceCount).toBe(1);
  });
  it('returns no total without required or preferred requirements and redistributes absent components', () => {
    const absent = calculateScore({ ...input, result: { ...input.result, requirements: [] } });
    expect(absent.total).toBeNull();
    const partial = calculateScore({
      ...input,
      result: { ...input.result, requirements: [input.result.requirements[0]] }
    });
    expect(partial.components.preferred.value).toBeNull();
    expect(partial.components.required.effectiveWeight).toBeGreaterThan(40);
  });
  it('caps clarity for keyword stuffing and gives no repeated terminology credit', () => {
    const stuffed = `${resumeText}\n${'javascript '.repeat(100)}`;
    const baseline = calculateScore(input);
    const result = calculateScore({ ...input, resumeText: stuffed });
    expect(result.keywordStuffing).toBe(true);
    expect(result.components.clarity.value).toBe(50);
    expect(result.components.terminology.value).toBe(baseline.components.terminology.value);
  });
  it('validates configured weights', () => {
    expect(() =>
      calculateScore({ ...input, weights: { ...DEFAULT_WEIGHTS, clarity: 1 } })
    ).toThrow();
  });
  it('reaches zero and one hundred at the coverage boundaries', () => {
    const weights = { required: 1, experience: 0, preferred: 0, clarity: 0, terminology: 0 };
    const direct = calculateScore({
      ...input,
      weights,
      result: { ...input.result, requirements: [input.result.requirements[0]] }
    });
    const missing = calculateScore({
      ...input,
      weights,
      result: {
        ...input.result,
        requirements: [{ ...input.result.requirements[0], match: 'missing', evidence: null }]
      }
    });
    expect(direct.total).toBe(100);
    expect(missing.total).toBe(0);
  });
});
