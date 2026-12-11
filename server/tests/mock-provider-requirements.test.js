import { describe, expect, it } from 'vitest';
import { createMockProvider } from '../src/integrations/ai/mock.provider.js';

describe('mock provider requirement classification', () => {
  it('recognizes skills under explicit required and preferred headings', async () => {
    const response = await createMockProvider().generate({
      resume: 'Built applications with Java and CSS.',
      job: 'Required skills:\n- Java\n- Docker\nPreferred skills:\n- CSS\nResponsibilities:\nUse Python for reporting.'
    });
    const requirements = JSON.parse(response.text).requirements;
    expect(requirements.find((item) => item.skill === 'Java')).toMatchObject({
      importance: 'required',
      match: 'direct'
    });
    expect(requirements.find((item) => item.skill === 'Docker')).toMatchObject({
      importance: 'required',
      match: 'missing'
    });
    expect(requirements.find((item) => item.skill === 'CSS').importance).toBe('preferred');
    expect(requirements.find((item) => item.skill === 'Python').importance).toBe('uncertain');
  });

  it('does not turn unclassified skills into required skills', async () => {
    const response = await createMockProvider().generate({
      resume: 'Python',
      job: 'We use Python.'
    });
    expect(JSON.parse(response.text).requirements[0].importance).toBe('uncertain');
  });
});
