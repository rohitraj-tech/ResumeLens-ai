import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UploadCloud } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { documentRequest, uploadResume } from './api';
import { AnalysisProcessing } from './AnalysisProcessing';
import './workflow.css';

const empty = {
  resumeName: '',
  resumeText: '',
  jobTitle: '',
  company: '',
  jobDescription: '',
  preferredSkills: ''
};
export function Workflow() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const pending = useRef(false);
  const lastRun = useRef(false);
  const saved = useRef({});
  const [consent, setConsent] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState('');
  const provider = useQuery({
    queryKey: ['workflow-provider'],
    queryFn: () => documentRequest('/analysis/config'),
    retry: false,
    staleTime: 30000
  });
  const draft = useQuery({
    queryKey: ['draft'],
    queryFn: () => documentRequest('/draft'),
    retry: false
  });
  const limits = useQuery({
    queryKey: ['document-limits'],
    queryFn: () => documentRequest('/document-limits'),
    retry: false
  });
  const [values, setValues] = useState(empty);
  const [step, setStep] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [file, setFile] = useState(null);
  const [duplicate, setDuplicate] = useState(null);
  useEffect(() => {
    if (draft.data?.draft) {
      const saved = draft.data.draft;
      setValues(Object.fromEntries(Object.keys(empty).map((key) => [key, saved[key] || ''])));
    }
  }, [draft.data]);
  function update(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
    setMessage('');
    setError('');
  }
  async function extract(selected) {
    if (!selected || busy) return;
    setFile(selected);
    setError('');
    setMessage('');
    setDuplicate(null);
    const extension = selected.name.toLowerCase().match(/\.(pdf|docx)$/)?.[1];
    const types = {
      pdf: 'application/pdf',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    };
    if (!extension || (selected.type && selected.type !== types[extension]))
      return setError('Choose a valid PDF or DOCX file.');
    if (selected.size > limits.data.fileBytes)
      return setError(`File exceeds the ${(limits.data.fileBytes / 1048576).toFixed(1)} MB limit.`);
    setBusy(true);
    setProgress(0);
    try {
      const result = await uploadResume(selected, setProgress);
      setValues((current) => ({ ...current, resumeName: selected.name, resumeText: result.text }));
      setDuplicate(result.duplicate);
      setMessage(
        result.sections.length
          ? `Detected sections: ${result.sections.join(', ')}`
          : 'Text extracted. Review and correct it below.'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }
  async function saveDraft() {
    setBusy(true);
    setError('');
    try {
      await documentRequest('/draft', { method: 'PUT', body: values });
      setMessage('Draft saved to your workspace.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function removeDraft() {
    setBusy(true);
    setError('');
    try {
      await documentRequest('/draft', { method: 'DELETE' });
      queryClient.setQueryData(['draft'], { draft: null });
      setValues(empty);
      setFile(null);
      setDuplicate(null);
      setStep(0);
      setMessage('Draft removed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function saveItem(type) {
    setBusy(true);
    setError('');
    try {
      await ensureSaved(type);
      setMessage(
        type === 'resume'
          ? 'Resume saved to your library.'
          : 'Job description saved to your library.'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function ensureSaved(type) {
    const body =
      type === 'resume'
        ? { name: values.resumeName, text: values.resumeText }
        : {
            title: values.jobTitle,
            company: values.company,
            description: values.jobDescription,
            preferredSkills: values.preferredSkills
              .split(',')
              .map((value) => value.trim())
              .filter(Boolean)
          };
    const key = JSON.stringify(body);
    if (saved.current[type]?.key === key) return saved.current[type].id;
    try {
      const response = await documentRequest(type === 'resume' ? '/resumes' : '/jobs', {
        method: 'POST',
        body
      });
      const id = response[type]._id;
      saved.current[type] = { key, id };
      return id;
    } catch (err) {
      if (type === 'resume' && err.code === 'DUPLICATE_RESUME' && err.details?.resumeId) {
        saved.current[type] = { key, id: err.details.resumeId };
        return err.details.resumeId;
      }
      throw err;
    }
  }
  function validate(target) {
    if (target >= 1 && (!values.resumeName.trim() || !values.resumeText.trim())) {
      setError('Enter a resume name and resume text before continuing.');
      setStep(0);
      return false;
    }
    if (
      target >= 2 &&
      (!values.jobTitle.trim() || !values.company.trim() || !values.jobDescription.trim())
    ) {
      setError('Enter the job title, company and job description before continuing.');
      setStep(1);
      return false;
    }
    const skills = values.preferredSkills
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    if (target >= 2 && (skills.length > 50 || skills.some((skill) => skill.length > 80))) {
      setError('Use at most 50 preferred skills, each up to 80 characters.');
      setStep(1);
      return false;
    }
    return true;
  }
  function goTo(target) {
    setError('');
    if (target <= step || validate(target)) setStep(target);
  }
  async function start(background = false) {
    if (pending.current || busy || !validate(2)) return;
    if (!provider.data) {
      setError('Provider configuration is unavailable. Please retry.');
      return;
    }
    if (provider.data.external && !consent) {
      setError('Please consent before sending your inputs to Gemini.');
      return;
    }
    lastRun.current = background;
    pending.current = true;
    setBusy(true);
    setRunError('');
    setError('');
    try {
      const resumeId = await ensureSaved('resume');
      const jobId = await ensureSaved('job');
      queryClient.invalidateQueries({ queryKey: ['analysis-options'] });
      setStep(3);
      setProcessing(true);
      const response = await documentRequest(background ? '/analysis-jobs' : '/analyses', {
        method: 'POST',
        body: { resumeId, jobId, consent }
      });
      if (background) setParams({ job: response.jobId });
      else {
        queryClient.setQueryData(
          ['analysis-detail', response.analysis._id],
          { analysis: response.analysis, execution: null },
          { updatedAt: 0 }
        );
        queryClient.invalidateQueries({ queryKey: ['analysis-list'] });
        navigate(`/app/analysis?id=${response.analysis._id}`);
      }
    } catch (err) {
      setStep(3);
      setRunError(err.message);
    } finally {
      setProcessing(false);
      setBusy(false);
      pending.current = false;
    }
  }
  if (draft.isPending || limits.isPending)
    return (
      <main className="overview page-width" role="status">
        Loading draft…
      </main>
    );
  if (draft.isError || limits.isError)
    return (
      <main className="overview page-width" role="alert">
        <p>Could not load your draft.</p>
        <button
          className="button secondary"
          onClick={() => {
            draft.refetch();
            limits.refetch();
          }}
        >
          Retry
        </button>
      </main>
    );
  const activeStep = params.has('job') ? 3 : step;
  return (
    <main className="overview page-width document-page analysis-workflow">
      <div className="eyebrow">YOUR WORKSPACE / NEW ANALYSIS</div>
      <h1>Prepare your inputs.</h1>
      <p>Bring your experience and the opportunity together, then review your results.</p>
      <ol className="workflow-nav" aria-label="Analysis steps">
        {['Resume', 'Job description', 'Review', 'Processing'].map((label, i) => (
          <li key={label}>
            <button
              className={activeStep === i ? 'current' : ''}
              onClick={() => goTo(i)}
              disabled={busy || Boolean(params.has('job')) || i === 3}
              aria-current={activeStep === i ? 'step' : undefined}
            >
              {i + 1}. {label}
            </button>
          </li>
        ))}
      </ol>
      <section className="panel document-panel">
        {activeStep === 0 && (
          <>
            <h2>Upload your resume</h2>
            <p>
              PDF or DOCX, up to {(limits.data.fileBytes / 1048576).toFixed(1)} MB. Scanned
              documents need OCR and cannot be extracted here.
            </p>
            <div
              className="drop-zone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                extract(e.dataTransfer.files[0]);
              }}
            >
              <UploadCloud size={26} />
              <strong>Drop a file here or select one</strong>
              <label className="button secondary">
                Choose file
                <input
                  className="sr-only"
                  type="file"
                  disabled={busy}
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => {
                    extract(e.target.files[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            {progress !== null && (
              <p role="status">
                Uploading: {progress}%{progress === 100 ? ' · Extracting text…' : ''}
              </p>
            )}
            {error && file && (
              <button className="button secondary" disabled={busy} onClick={() => extract(file)}>
                Retry upload
              </button>
            )}
            <label className="auth-field">
              Resume name
              <input
                maxLength={160}
                value={values.resumeName}
                onChange={(e) => update('resumeName', e.target.value)}
              />
            </label>
            <label className="auth-field">
              Extracted text or paste your resume
              <textarea
                maxLength={limits.data.resumeChars}
                rows={12}
                value={values.resumeText}
                onChange={(e) => update('resumeText', e.target.value)}
              />
            </label>
            <button
              className="button text-button"
              disabled={busy || (!file && !values.resumeName && !values.resumeText)}
              onClick={() => {
                setValues((current) => ({ ...current, resumeName: '', resumeText: '' }));
                setFile(null);
                setDuplicate(null);
                setError('');
                setMessage('');
              }}
            >
              Clear resume input
            </button>
            {duplicate && (
              <p className="document-warning">
                A matching resume already exists: {duplicate.name}. You can edit your text or use
                the existing library item.
              </p>
            )}
          </>
        )}
        {activeStep === 1 && (
          <>
            <h2>Describe the opportunity</h2>
            <label className="auth-field">
              Job title
              <input
                maxLength={160}
                value={values.jobTitle}
                onChange={(e) => update('jobTitle', e.target.value)}
              />
            </label>
            <label className="auth-field">
              Company name
              <input
                maxLength={160}
                value={values.company}
                onChange={(e) => update('company', e.target.value)}
              />
            </label>
            <label className="auth-field">
              Job description
              <textarea
                maxLength={limits.data.jobChars}
                rows={12}
                value={values.jobDescription}
                onChange={(e) => update('jobDescription', e.target.value)}
              />
            </label>
            <label className="auth-field">
              Preferred skills (optional, comma-separated)
              <input
                maxLength={4000}
                value={values.preferredSkills}
                onChange={(e) => update('preferredSkills', e.target.value)}
              />
            </label>
          </>
        )}
        {activeStep === 2 && (
          <>
            <h2>Review and save</h2>
            <p>Review your inputs. Use the previous steps to make corrections.</p>
            <div className="review-block">
              <strong>{values.resumeName || 'Untitled resume'}</strong>
              <pre>{values.resumeText || 'No resume text yet.'}</pre>
              <button className="button text-button" disabled={busy} onClick={() => goTo(0)}>
                Edit resume
              </button>
              <button
                className="button secondary"
                disabled={busy || !values.resumeName.trim() || !values.resumeText.trim()}
                onClick={() => saveItem('resume')}
              >
                Save resume to library
              </button>
            </div>
            <Link className="button primary" to="/app/analysis">
              Continue to analysis
            </Link>
            <div className="review-block">
              <strong>
                {values.jobTitle || 'No job title'} {values.company && `· ${values.company}`}
              </strong>
              <pre>{values.jobDescription || 'No job description yet.'}</pre>
              <p>Preferred skills: {values.preferredSkills || 'None'}</p>
              <button className="button text-button" disabled={busy} onClick={() => goTo(1)}>
                Edit job description
              </button>
              <button
                className="button secondary"
                disabled={
                  busy ||
                  !values.jobTitle.trim() ||
                  !values.company.trim() ||
                  !values.jobDescription.trim()
                }
                onClick={() => saveItem('job')}
              >
                Save job to library
              </button>
            </div>
            <div className="workflow-privacy">
              <strong>
                {provider.isPending
                  ? 'Checking provider…'
                  : provider.isError
                    ? 'Provider unavailable'
                    : provider.data.external
                      ? `External provider · ${provider.data.model}`
                      : 'Mock simulation · not live AI'}
              </strong>
              {provider.isError && (
                <button className="button secondary" onClick={() => provider.refetch()}>
                  Retry provider check
                </button>
              )}
              {provider.data?.external ? (
                <>
                  <p>
                    Your resume and job description will be sent to Google Gemini. Contact masking
                    is best effort; personal details may remain. Google may retain or use data under
                    its{' '}
                    <a
                      href="https://ai.google.dev/gemini-api/terms"
                      target="_blank"
                      rel="noreferrer"
                    >
                      terms
                    </a>
                    .
                  </p>
                  <label>
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(event) => setConsent(event.target.checked)}
                    />{' '}
                    I consent to sending these inputs to Google Gemini.
                  </label>
                </>
              ) : (
                provider.data && (
                  <p>
                    Mock mode runs on the application server without calling an AI model. Results
                    are for demonstration only.
                  </p>
                )
              )}
              <p>
                Resume text and job details are saved to your workspace. An analysis stores
                contact-masked snapshots.
              </p>
            </div>
            <div className="document-actions">
              <button
                className="button primary"
                disabled={busy || !provider.data}
                onClick={() => start(false)}
              >
                Start analysis
              </button>
              <button
                className="button secondary"
                disabled={busy || !provider.data}
                onClick={() => start(true)}
              >
                Run in background
              </button>
            </div>
            {busy && (
              <p role="status">
                {pending.current ? 'Saving your inputs and starting analysis…' : 'Saving…'}
              </p>
            )}
            <p className="helper">
              Background analysis requires the queue and a running worker. Running jobs can be
              requested to cancel before validation; an in-flight provider call may still finish.
            </p>
          </>
        )}
        {activeStep === 3 && (
          <AnalysisProcessing
            jobId={params.get('job')}
            processing={processing}
            error={runError}
            external={provider.data?.external ?? true}
            consent={consent}
            setConsent={setConsent}
            onRetry={() => start(lastRun.current)}
            onEdit={() => {
              setParams({});
              setStep(2);
              setRunError('');
            }}
            onComplete={(id) => navigate(`/app/analysis?id=${id}`, { replace: true })}
            onTrack={(id) => setParams({ job: id }, { replace: true })}
          />
        )}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        {message && <p role="status">{message}</p>}
        <div className="document-actions">
          {activeStep > 0 && activeStep < 3 && (
            <button className="button secondary" disabled={busy} onClick={() => goTo(step - 1)}>
              Back
            </button>
          )}
          {activeStep < 2 && (
            <button className="button primary" disabled={busy} onClick={() => goTo(step + 1)}>
              Continue
            </button>
          )}
          {activeStep < 3 && (
            <button className="button secondary" disabled={busy} onClick={saveDraft}>
              Save draft
            </button>
          )}
          {activeStep < 3 && (
            <button className="button text-button" disabled={busy} onClick={removeDraft}>
              Remove draft
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
