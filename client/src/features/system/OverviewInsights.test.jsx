import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { OverviewInsights } from './OverviewInsights';

describe('overview insights', () => {
  it('shows only quotations whose saved offsets match the resume snapshot', () => {
    const detail = {
      data: {
        analysis: {
          resumeSnapshot: 'JavaScript experience',
          result: {
            requirements: [
              {
                skill: 'JavaScript',
                importance: 'required',
                match: 'direct',
                evidence: { quote: 'JavaScript', start: 0, end: 10 }
              },
              {
                skill: 'Python',
                importance: 'required',
                match: 'uncertain',
                evidence: { quote: 'Python', start: 0, end: 6 }
              }
            ],
            recommendations: []
          }
        }
      }
    };
    render(
      <MemoryRouter>
        <OverviewInsights detail={detail} latest={{ _id: 'synthetic' }} />
      </MemoryRouter>
    );
    expect(screen.getByText('“JavaScript”')).toBeInTheDocument();
    expect(screen.queryByText('“Python”')).not.toBeInTheDocument();
    expect(
      screen.getByText('No recommendations were generated for this analysis.')
    ).toBeInTheDocument();
  });
});
