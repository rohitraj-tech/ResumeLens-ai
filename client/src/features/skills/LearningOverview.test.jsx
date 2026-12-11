import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LearningOverview } from './LearningOverview';

afterEach(cleanup);
describe('learning overview', () => {
  it('counts unique actionable skills and gives required requirements priority', () => {
    const requirements = [
      { skill: 'React', normalizedSkill: 'react', importance: 'preferred', match: 'related' },
      { skill: 'React', normalizedSkill: 'react', importance: 'required', match: 'missing' },
      { skill: 'Python', normalizedSkill: 'python', importance: 'required', match: 'missing' },
      {
        skill: 'JavaScript',
        normalizedSkill: 'javascript',
        importance: 'required',
        match: 'direct'
      }
    ];
    render(
      <LearningOverview
        requirements={requirements}
        tasks={[{ skillKey: 'react', completed: true }]}
      />
    );
    expect(screen.getByText('1 / 2 completed')).toBeInTheDocument();
    expect(screen.getAllByText('HIGH PRIORITY')).toHaveLength(2);
    expect(screen.queryByText('JavaScript')).not.toBeInTheDocument();
    expect(screen.getByText(/does not prove professional ability/)).toBeInTheDocument();
  });
});
