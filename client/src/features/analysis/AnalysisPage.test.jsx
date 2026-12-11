import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AnalysisPage } from './AnalysisPage';

vi.mock('@/features/documents/api', () => ({ documentRequest: vi.fn() }));
vi.mock('./AnalysisDashboard', () => ({
  AnalysisDashboard: ({ analysis }) => <div>Result: {analysis._id}</div>
}));
import { documentRequest } from '@/features/documents/api';

describe('analysis response', () => {
  it('shows the saved result without waiting for the follow-up metadata request', async () => {
    documentRequest.mockImplementation((path, options) => {
      if (path === '/analysis/config')
        return Promise.resolve({ external: false, provider: 'mock' });
      if (path.startsWith('/resumes?'))
        return Promise.resolve({ items: [{ _id: 'resume', name: 'Sample resume' }] });
      if (path.startsWith('/jobs?'))
        return Promise.resolve({ items: [{ _id: 'job', title: 'Developer', company: 'Example' }] });
      if (path.startsWith('/analyses?')) return Promise.resolve({ items: [] });
      if (path === '/analyses' && options?.method === 'POST')
        return Promise.resolve({ analysis: { _id: 'result' } });
      if (path === '/analyses/result') return new Promise(() => {});
      throw new Error(`Unexpected request ${path}`);
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/app/analysis']}>
          <AnalysisPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(await screen.findByText('Real AI is not enabled in this preview.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Saved resume'), { target: { value: 'resume' } });
    fireEvent.change(screen.getByLabelText('Saved job description'), { target: { value: 'job' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));
    const result = await screen.findByText('Result: result');
    expect(result).toBeInTheDocument();
    await waitFor(() => expect(result.closest('[tabindex="-1"]')).toHaveFocus());
    expect(
      result.compareDocumentPosition(screen.getByRole('heading', { name: 'Previous analyses' })) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    await waitFor(() => expect(documentRequest).toHaveBeenCalledWith('/analyses/result'));
  });
});
