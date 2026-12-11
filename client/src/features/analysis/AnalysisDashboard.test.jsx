import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AnalysisDashboard } from './AnalysisDashboard';
import { MemoryRouter } from 'react-router-dom';
import { ScoreSummary } from './ScoreSummary';
afterEach(cleanup);

const analysis = {
  provider: 'mock',
  model: 'demo',
  promptVersion: 'v1',
  resumeSnapshot: 'SKILLS\nJavaScript',
  result: {
    evidenceNotice: 'Quotation is not proof of ability.',
    warnings: [],
    resumeSkills: [],
    experience: [],
    recommendations: [],
    unsupportedClaims: [],
    requirements: [
      {
        skill: 'JavaScript',
        importance: 'required',
        match: 'direct',
        jobEvidence: { quote: 'JavaScript' },
        evidence: { quote: 'JavaScript', start: 7, end: 17 }
      },
      {
        skill: 'Python',
        importance: 'required',
        match: 'missing',
        jobEvidence: { quote: 'Python' },
        evidence: null
      }
    ]
  }
};
describe('analysis dashboard', () => {
  it('shows the old-score empty state and explores verified and missing evidence', () => {
    const { container, unmount } = render(
      <MemoryRouter>
        <AnalysisDashboard analysis={analysis} execution={null} />
      </MemoryRouter>
    );
    expect(screen.getByText('This analysis predates scoring.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Evidence' }));
    expect(container.querySelector('.evidence-selected')).toHaveTextContent('JavaScript');
    fireEvent.click(screen.getByRole('button', { name: 'Python' }));
    expect(screen.getByText('No supporting evidence found.')).toBeInTheDocument();
    expect(container.querySelector('.evidence-selected')).toBeNull();
    unmount();
  });
  it('shows real coverage counts and opens evidence for a missing requirement', () => {
    render(
      <MemoryRouter>
        <AnalysisDashboard analysis={analysis} execution={null} />
      </MemoryRouter>
    );
    expect(
      screen.getByRole('img', { name: 'Direct: 1, Related: 0, Missing: 1, Uncertain: 0' })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Review evidence for Python →' }));
    expect(screen.getByText('No supporting evidence found.')).toBeInTheDocument();
  });
  it('prioritizes required gaps and never treats an unverified skill as experience', () => {
    const withGaps = {
      ...analysis,
      result: {
        ...analysis.result,
        requirements: [
          { skill: 'Docker', importance: 'preferred', match: 'related' },
          { skill: 'Python', importance: 'required', match: 'missing' }
        ]
      }
    };
    render(
      <MemoryRouter>
        <AnalysisDashboard analysis={withGaps} execution={null} />
      </MemoryRouter>
    );
    const checklist = screen.getByRole('region', { name: 'What to add or review' });
    expect(checklist.querySelector('li strong')).toHaveTextContent('Python');
    expect(checklist).toHaveTextContent(
      'Add skills, projects or details only when they reflect your real experience'
    );
    expect(checklist).toHaveTextContent('Related evidence was found');
  });
  it('filters and sorts requirements without losing their original evidence selection', () => {
    render(
      <MemoryRouter>
        <AnalysisDashboard analysis={analysis} execution={null} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Skills' }));
    fireEvent.change(screen.getByLabelText('Match status'), { target: { value: 'missing' } });
    expect(screen.queryByRole('button', { name: /JavaScript.*direct/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'alphabetical' } });
    fireEvent.click(screen.getByRole('button', { name: /Python.*missing/ }));
    expect(screen.getByText('No supporting evidence found.')).toBeInTheDocument();
  });
  it('does not show an invalid or mismatched resume quotation', () => {
    const broken = {
      ...analysis,
      result: {
        ...analysis.result,
        requirements: [
          {
            ...analysis.result.requirements[0],
            evidence: { quote: 'JavaScript', start: -1, end: 17 }
          }
        ]
      }
    };
    const { container } = render(
      <MemoryRouter>
        <AnalysisDashboard analysis={broken} execution={null} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Evidence' }));
    expect(
      screen.getByText('This quotation cannot be reverified against the saved snapshot.')
    ).toBeInTheDocument();
    expect(container.querySelector('.evidence-selected')).toBeNull();
  });
  it('renders the actual numeric score and unavailable state in the circular indicator', () => {
    const { rerender } = render(
      <ScoreSummary scoring={{ total: 73.25, version: 'match-v1', components: {} }} />
    );
    expect(
      screen.getByRole('img', { name: 'Estimated job-match score: 73.25 percent' })
    ).toBeInTheDocument();
    rerender(<ScoreSummary scoring={null} />);
    expect(
      screen.getByRole('img', { name: 'Estimated job-match score unavailable' })
    ).toBeInTheDocument();
  });
  it('explains how to recover from an unavailable mock score', () => {
    render(
      <MemoryRouter>
        <AnalysisDashboard
          analysis={{
            ...analysis,
            scoring: { total: null, unavailableReason: 'No requirements', components: {} }
          }}
          execution={null}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'How to get a score' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Edit job description/ })).toHaveAttribute(
      'href',
      '/app/jobs'
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Improvements' }));
    expect(
      screen.getByText(/Mock mode does not generate personalized AI rewrites/)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open Improvement Studio/ })).toHaveAttribute(
      'href',
      '/app/studio'
    );
  });
});
