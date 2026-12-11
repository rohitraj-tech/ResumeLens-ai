import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { documentRequest } from '@/features/documents/api';

const failureMessages = {
  AI_QUOTA_EXHAUSTED:
    'Daily AI usage limit reached. Your inputs remain saved; try again when the limit resets.',
  AI_PROVIDER_QUOTA: 'The AI provider quota is exhausted. Your inputs remain saved.',
  AI_TIMEOUT: 'The AI provider timed out. Your inputs remain saved.',
  AI_PROVIDER_FAILED: 'The AI provider could not complete this analysis. Your inputs remain saved.',
  AI_RETRY_EXHAUSTED: 'The job could not be completed after retries. Your inputs remain saved.'
};

export function BackgroundJobStatus({ jobId, consent, external, setParams }) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const status = useQuery({
    queryKey: ['analysis-job', jobId],
    queryFn: () => documentRequest(`/analysis-jobs/${jobId}`),
    retry: false,
    refetchInterval: (query) => {
      const value = query.state.data?.job?.status;
      if (query.state.error || ['completed', 'failed', 'cancelled'].includes(value)) return false;
      return value === 'running' || value === 'validating' ? 3000 : 1500;
    }
  });
  useEffect(() => {
    const job = status.data?.job;
    if (job?.status === 'completed' && job.analysisId) {
      client.invalidateQueries({ queryKey: ['analysis-list'] });
      setParams({ id: job.analysisId }, { replace: true });
    }
  }, [status.data, client, setParams]);
  async function perform(action) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  function cancel() {
    return perform(async () => {
      await documentRequest(`/analysis-jobs/${jobId}/cancel`, { method: 'POST', body: {} });
      await status.refetch();
    });
  }
  function retry() {
    const job = status.data?.job;
    if (!job?.resumeId || !job?.jobDescriptionId) return;
    return perform(async () => {
      const response = await documentRequest('/analysis-jobs', {
        method: 'POST',
        body: {
          resumeId: job.resumeId,
          jobId: job.jobDescriptionId,
          ...(job.resumeVersionId ? { resumeVersionId: job.resumeVersionId } : {}),
          consent
        }
      });
      setParams({ job: response.jobId });
    });
  }
  const job = status.data?.job;
  return (
    <div role="status">
      <p>
        Background job:{' '}
        {status.isPending
          ? 'Checking status…'
          : status.isError
            ? 'Status unavailable.'
            : job?.status}
      </p>
      {job?.errorCode && <p>{failureMessages[job.errorCode] || `Reason: ${job.errorCode}`}</p>}
      {['initializing', 'queued'].includes(job?.status) && (
        <button className="button secondary" disabled={busy} onClick={cancel}>
          Cancel queued job
        </button>
      )}
      {job?.status === 'running' && !job.cancelRequested && (
        <button className="button secondary" disabled={busy} onClick={cancel}>
          Request cancellation
        </button>
      )}
      {job?.status === 'running' && job.cancelRequested && (
        <p>
          Cancellation requested. The current provider request may finish and consume quota; the
          worker will stop before validation when possible. A result already saved may complete.
        </p>
      )}
      {['failed', 'cancelled'].includes(job?.status) && (
        <button
          className="button secondary"
          disabled={busy || (external && !consent)}
          onClick={retry}
        >
          Retry background analysis
        </button>
      )}
      {status.isError && (
        <button className="button secondary" onClick={() => status.refetch()}>
          Retry status
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
