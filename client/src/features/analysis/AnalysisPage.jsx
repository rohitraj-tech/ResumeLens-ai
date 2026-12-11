import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { documentRequest } from '@/features/documents/api';
import { AnalysisDashboard } from './AnalysisDashboard';
import { BackgroundJobStatus } from './BackgroundJobStatus';

export function AnalysisPage() {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [resumeId, setResumeId] = useState('');
  const [jobId, setJobId] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const resultRef = useRef(null);
  const options = useQuery({
    queryKey: ['analysis-options'],
    queryFn: async () => {
      const [config, resumes, jobs] = await Promise.all([
        documentRequest('/analysis/config'),
        documentRequest('/resumes?limit=50'),
        documentRequest('/jobs?limit=50')
      ]);
      return { config, resumes: resumes.items, jobs: jobs.items };
    },
    staleTime: 30000,
    retry: false
  });
  const history = useQuery({
    queryKey: ['analysis-list', page],
    queryFn: () => documentRequest(`/analyses?page=${page}&limit=10`),
    staleTime: 30000,
    retry: false
  });
  const selectedId = params.get('id');
  const trackedJobId = params.get('job');
  const selected = useQuery({
    queryKey: ['analysis-detail', selectedId],
    queryFn: () => documentRequest(`/analyses/${selectedId}`),
    enabled: Boolean(selectedId),
    staleTime: 30000,
    retry: false
  });
  const hasResult = Boolean(selected.data);
  useEffect(() => {
    if (!selectedId || !hasResult || !resultRef.current) return;
    resultRef.current.scrollIntoView?.({ block: 'start', behavior: 'auto' });
    resultRef.current.focus({ preventScroll: true });
  }, [selectedId, hasResult, options.isSuccess]);
  async function create() {
    setBusy(true);
    setError('');
    try {
      const response = await documentRequest('/analyses', {
        method: 'POST',
        body: { resumeId, jobId, consent }
      });
      // Display the persisted result immediately while execution metadata is refreshed.
      client.setQueryData(
        ['analysis-detail', response.analysis._id],
        { analysis: response.analysis, execution: null },
        { updatedAt: 0 }
      );
      setParams({ id: response.analysis._id });
      client.invalidateQueries({ queryKey: ['analysis-list'] });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function createBackground() {
    setBusy(true);
    setError('');
    try {
      const response = await documentRequest('/analysis-jobs', {
        method: 'POST',
        body: { resumeId, jobId, consent }
      });
      setParams({ job: response.jobId });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function removeAnalysis() {
    if (!window.confirm('Delete this analysis and its saved input snapshots?')) return;
    setBusy(true);
    setError('');
    try {
      await documentRequest(`/analyses/${selectedId}`, { method: 'DELETE' });
      client.removeQueries({ queryKey: ['analysis-detail', selectedId] });
      setParams({});
      client.invalidateQueries({ queryKey: ['analysis-list'] });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (options.isPending)
    return (
      <main className="overview page-width" role="status">
        Loading analysis options…
      </main>
    );
  if (options.isError)
    return (
      <main className="overview page-width" role="alert">
        <p>Unable to load analysis options.</p>
        <button className="button secondary" onClick={() => options.refetch()}>
          Retry
        </button>
      </main>
    );
  return (
    <main className="overview page-width document-page">
      <div className="eyebrow">YOUR WORKSPACE / ANALYSIS</div>
      <h1>Understand your fit.</h1>
      <p>Compare saved inputs and inspect the evidence behind each result.</p>
      <p>
        Each new analysis stores contact-masked copies of both inputs for scoring and evidence.
        Masking is best effort; deleting an analysis removes these copies.
      </p>
      <section className="panel document-panel">
        <div className="section-label">
          {options.data.config.external
            ? 'EXTERNAL PROVIDER · GEMINI'
            : 'MOCK SIMULATION · NOT LIVE AI'}
        </div>
        {!options.data.config.external && (
          <div className="privacy-notice">
            <strong>Real AI is not enabled in this preview.</strong>
            <p>
              The mock uses a small fixed skill list and does not call an AI model. Results here are
              for demonstration only.
            </p>
            <details>
              <summary>How to enable Gemini</summary>
              <p>
                In Google AI Studio, first verify that the selected model has free-tier access and
                that billing is disabled for your project. Then configure the server's local .env
                file with AI_PROVIDER=gemini, GEMINI_API_KEY and AI_FREE_TIER_CONFIRMED=true. Start
                the backend normally without an AI_PROVIDER=mock environment override. Never share
                your key in chat or put it in the frontend.
              </p>
              <p>
                <a href="https://aistudio.google.com/" target="_blank" rel="noreferrer">
                  Open Google AI Studio
                </a>
                {' · '}
                <a
                  href="https://ai.google.dev/gemini-api/docs/rate-limits"
                  target="_blank"
                  rel="noreferrer"
                >
                  Check free-tier limits
                </a>
              </p>
            </details>
          </div>
        )}
        {options.data.config.external && (
          <div className="privacy-notice">
            <strong>Before you continue</strong>
            <p>Active AI model: {options.data.config.model}</p>
            <p>
              Your resume and job description will be sent to Google Gemini. Contact details are
              redacted where detected, but other personal information may remain. Google’s free tier
              may use submitted content to improve its products. Review the{' '}
              <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">
                Google terms
              </a>{' '}
              before agreeing.
            </p>
            <label>
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
              />{' '}
              I consent to sending these inputs to Google Gemini.
            </label>
          </div>
        )}
        <label className="auth-field">
          Saved resume
          <select value={resumeId} onChange={(event) => setResumeId(event.target.value)}>
            <option value="">Select a resume</option>
            {options.data.resumes.map((item) => (
              <option key={item._id} value={item._id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="auth-field">
          Saved job description
          <select value={jobId} onChange={(event) => setJobId(event.target.value)}>
            <option value="">Select a job</option>
            {options.data.jobs.map((item) => (
              <option key={item._id} value={item._id}>
                {item.title} · {item.company}
              </option>
            ))}
          </select>
        </label>
        <p>
          Showing up to 50 recent saved items.{' '}
          <Link className="text-link" to="/app/prepare">
            Prepare inputs
          </Link>
        </p>
        {(!resumeId || !jobId) && (
          <p>Select both a saved resume and job description to run analysis.</p>
        )}
        <button
          className="button primary"
          disabled={busy || !resumeId || !jobId || (options.data.config.external && !consent)}
          onClick={create}
        >
          {busy ? 'Analyzing…' : 'Run analysis'}
        </button>
        <button
          className="button secondary"
          disabled={busy || !resumeId || !jobId || (options.data.config.external && !consent)}
          onClick={createBackground}
        >
          Run in background
        </button>
        <p>Background analysis requires the configured queue and a running worker.</p>
        {trackedJobId && (
          <BackgroundJobStatus
            key={trackedJobId}
            jobId={trackedJobId}
            consent={consent}
            external={options.data.config.external}
            setParams={setParams}
          />
        )}
        {busy && <p role="status">Analyzing your saved inputs. This may take a moment.</p>}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
      </section>
      {selectedId && selected.isPending && <p role="status">Loading analysis…</p>}
      {selected.isError && (
        <div role="alert">
          <p>Could not load this analysis.</p>
          <button className="button secondary" onClick={() => selected.refetch()}>
            Retry
          </button>
        </div>
      )}
      {selected.data && (
        <div
          ref={resultRef}
          tabIndex={-1}
          aria-label="Analysis result"
          style={{ scrollMarginTop: '5rem' }}
        >
          <AnalysisDashboard
            key={selectedId}
            analysis={selected.data.analysis}
            execution={selected.data.execution}
          />
          <button className="button text-button" disabled={busy} onClick={removeAnalysis}>
            Delete analysis
          </button>
        </div>
      )}
      <section className="panel document-panel">
        <h2>Previous analyses</h2>
        {history.isPending && <p role="status">Loading analyses…</p>}
        {history.isError && (
          <div role="alert">
            <p>Unable to load analyses.</p>
            <button className="button secondary" onClick={() => history.refetch()}>
              Retry
            </button>
          </div>
        )}
        {history.data?.items.length === 0 && <p>No analyses yet.</p>}
        {history.data?.items.map((item) => (
          <button
            className="library-item"
            key={item._id}
            onClick={() => setParams({ id: item._id })}
          >
            <strong>{item.provider === 'mock' ? 'Mock simulation' : item.model}</strong>
            <span>{new Date(item.createdAt).toLocaleString()}</span>
          </button>
        ))}
        <div className="document-actions">
          <button
            className="button secondary"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>Page {page}</span>
          <button
            className="button secondary"
            disabled={!history.data || history.data.items.length < 10}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      </section>
    </main>
  );
}
