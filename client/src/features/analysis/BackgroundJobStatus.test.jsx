import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { documentRequest } from '@/features/documents/api';
import { BackgroundJobStatus } from './BackgroundJobStatus';

vi.mock('@/features/documents/api', () => ({ documentRequest: vi.fn() }));
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);
function show(setParams = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BackgroundJobStatus jobId="job-one" consent={false} external={false} setParams={setParams} />
    </QueryClientProvider>
  );
  return setParams;
}
describe('background job status', () => {
  it('opens a completed persisted analysis', async () => {
    documentRequest.mockResolvedValue({ job: { status: 'completed', analysisId: 'analysis-one' } });
    const setParams = show();
    await waitFor(() =>
      expect(setParams).toHaveBeenCalledWith({ id: 'analysis-one' }, { replace: true })
    );
  });
  it('retries a cancelled job using its saved input identifiers', async () => {
    documentRequest.mockImplementation(async (path) =>
      path === '/analysis-jobs/job-one'
        ? {
            job: {
              status: 'cancelled',
              resumeId: 'resume-one',
              jobDescriptionId: 'job-description-one'
            }
          }
        : { jobId: 'job-two' }
    );
    const setParams = show();
    fireEvent.click(await screen.findByRole('button', { name: 'Retry background analysis' }));
    await waitFor(() => expect(setParams).toHaveBeenCalledWith({ job: 'job-two' }));
    expect(documentRequest).toHaveBeenCalledWith('/analysis-jobs', {
      method: 'POST',
      body: { resumeId: 'resume-one', jobId: 'job-description-one', consent: false }
    });
  });
  it('explains quota exhaustion without claiming the analysis succeeded', async () => {
    documentRequest.mockResolvedValue({
      job: { status: 'failed', errorCode: 'AI_QUOTA_EXHAUSTED' }
    });
    show();
    expect(await screen.findByText(/Daily AI usage limit reached/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry background analysis' })).toBeInTheDocument();
  });
  it('shows a running cancellation as requested rather than immediately cancelled', async () => {
    let requested = false;
    documentRequest.mockImplementation(async (path, options) => {
      if (options?.method === 'POST') requested = true;
      return { job: { status: 'running', cancelRequested: requested } };
    });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Request cancellation' }));
    expect(await screen.findByText(/Cancellation requested/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Retry background analysis' })
    ).not.toBeInTheDocument();
    expect(documentRequest).toHaveBeenCalledWith('/analysis-jobs/job-one/cancel', {
      method: 'POST',
      body: {}
    });
  });
});
