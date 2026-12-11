import { useCallback } from 'react';
import { LoaderCircle } from 'lucide-react';
import { BackgroundJobStatus } from '@/features/analysis/BackgroundJobStatus';

export function AnalysisProcessing({
  jobId,
  processing,
  error,
  external,
  consent,
  setConsent,
  onRetry,
  onEdit,
  onComplete,
  onTrack
}) {
  const setJobParams = useCallback(
    (params) => {
      if (params.id) onComplete(params.id);
      else if (params.job) onTrack(params.job);
    },
    [onComplete, onTrack]
  );
  return (
    <div className="workflow-processing">
      <div className="workflow-processing-icon">
        <LoaderCircle size={26} className={processing ? 'spin' : ''} />
      </div>
      <span className="eyebrow">ANALYSIS / 04</span>
      <h2>Analysis status</h2>
      {processing && (
        <p role="status">
          Submitting your saved inputs. This may take a moment; no progress percentage is available.
        </p>
      )}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <p>Your inputs may already be saved. Check the error and review them before retrying.</p>
          <button className="button secondary" onClick={onRetry}>
            Retry analysis
          </button>{' '}
          <button className="button text-button" onClick={onEdit}>
            Edit inputs
          </button>
        </div>
      )}
      {jobId && (
        <>
          <p>
            Tracking job {jobId}. This page can be refreshed. A running job can be requested to
            cancel before validation; an in-flight provider request may still consume quota.
          </p>
          {external && (
            <label>
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
              />{' '}
              I consent to sending these inputs to Google Gemini if I retry.
            </label>
          )}
          <BackgroundJobStatus
            key={jobId}
            jobId={jobId}
            consent={consent}
            external={external}
            setParams={setJobParams}
          />
        </>
      )}
    </div>
  );
}
