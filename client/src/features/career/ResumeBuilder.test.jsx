import { describe, expect, it } from 'vitest';
import { buildResume } from './ResumeBuilder';

describe('resume builder', () => {
  it('includes supplied facts and does not invent omitted sections', () => {
    const resume = buildResume({
      name: 'Asha',
      contact: '',
      target: 'Developer',
      summary: '',
      skills: 'React',
      experience: '',
      projects: 'Built a portfolio',
      education: ''
    });
    expect(resume).toContain('Asha');
    expect(resume).toContain('SKILLS\nReact');
    expect(resume).toContain('PROJECTS\nBuilt a portfolio');
    expect(resume).not.toContain('EXPERIENCE');
    expect(resume).not.toContain('EDUCATION');
  });
});
