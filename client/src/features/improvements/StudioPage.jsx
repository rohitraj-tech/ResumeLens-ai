import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { documentRequest } from '@/features/documents/api';
import { ResumeBuilder } from '@/features/career/ResumeBuilder';
import { SuggestionCard } from './SuggestionCard';
import { useUnsavedChanges } from './useUnsavedChanges';
import './studio.css';

export function StudioPage() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [resumeId, setResumeId] = useState('');
  const [versionId, setVersionId] = useState('');
  const [lineIndex, setLineIndex] = useState('');
  const [draft, setDraft] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [past, setPast] = useState([]);
  const [label, setLabel] = useState('');
  const [summary, setSummary] = useState('');
  const [saved, setSaved] = useState(null);
  const [analysisId, setAnalysisId] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const options = useQuery({
    queryKey: ['studio-options'],
    queryFn: async () => {
      const [resumes, analyses, config, limits] = await Promise.all([
        documentRequest('/resumes?limit=50'),
        documentRequest('/analyses?limit=50'),
        documentRequest('/analysis/config'),
        documentRequest('/document-limits')
      ]);
      return { resumes: resumes.items, analyses: analyses.items, config, limits };
    },
    retry: false
  });
  const versions = useQuery({
    queryKey: ['studio-versions', resumeId],
    queryFn: () => documentRequest(`/resumes/${resumeId}/versions?limit=50`),
    enabled: Boolean(resumeId),
    retry: false
  });
  const selected = useQuery({
    queryKey: ['version', resumeId, versionId],
    queryFn: () => documentRequest(`/resumes/${resumeId}/versions/${versionId}`),
    enabled: Boolean(resumeId && versionId),
    retry: false
  });
  const dirty =
    loaded &&
    (saved
      ? draft !== saved.text
      : draft !== selected.data?.version.text || suggestions.length > 0);
  useUnsavedChanges(dirty);
  function canDiscard() {
    return !dirty || window.confirm('You have unsaved studio changes. Discard them?');
  }
  function resetVersion(id) {
    setVersionId(id);
    setLineIndex('');
    setDraft('');
    setLoaded(false);
    setSuggestions([]);
    setPast([]);
    setSaved(null);
    setError('');
    setNotice('');
  }
  function commit(text, entries) {
    setPast((items) => [...items.slice(-49), { draft, suggestions }]);
    setDraft(text);
    setSuggestions(entries);
    setSaved(null);
  }
  function undo() {
    if (!past.length) return;
    const previous = past[past.length - 1];
    setDraft(previous.draft);
    setSuggestions(previous.suggestions);
    setPast(past.slice(0, -1));
    setSaved(null);
    setNotice('Last change undone.');
  }
  async function suggest() {
    const line = selected.data.version.text.split('\n')[Number(lineIndex)];
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await documentRequest('/improvements/suggest', {
        method: 'POST',
        body: { resumeId, versionId, bullet: line, consent }
      });
      commit(draft, [
        ...suggestions,
        { ...response, lineIndex: Number(lineIndex), edited: false, status: 'pending' }
      ]);
      setNotice(
        response.cached
          ? 'Previously validated cached suggestion reused; no provider request was made.'
          : response.provider === 'mock'
            ? 'Mock formatting suggestion created; not live AI.'
            : 'Suggestion created. Review it for accuracy.'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function suggestSeveral() {
    const candidates = selected.data.version.text
      .split('\n')
      .map((line, index) => ({ line, index }))
      .filter(
        ({ line }) =>
          line.trim().length >= 20 &&
          line.length <= 1000 &&
          !/@|https?:\/\/|\b\d[\d\s()+-]{8,}\d\b/i.test(line)
      )
      .slice(0, 5);
    if (!candidates.length) {
      setError('No eligible lines found. Select a line manually to request a suggestion.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    const additions = [];
    try {
      for (const candidate of candidates) {
        const response = await documentRequest('/improvements/suggest', {
          method: 'POST',
          body: { resumeId, versionId, bullet: candidate.line, consent }
        });
        additions.push({
          ...response,
          lineIndex: candidate.index,
          edited: false,
          status: 'pending'
        });
      }
      setNotice(`${additions.length} suggestions ready. Review each before accepting.`);
    } catch (err) {
      setError(`${err.message} ${additions.length} suggestions were retained.`);
    } finally {
      if (additions.length) commit(draft, [...suggestions, ...additions]);
      setBusy(false);
    }
  }
  function decide(index, decision) {
    const item = suggestions[index];
    let next = draft;
    if (decision === 'accepted') {
      const lines = draft.split('\n');
      if (lines[item.lineIndex] !== item.original) {
        setError(
          'This line has changed. Select the original version and review your draft before applying.'
        );
        return;
      }
      if (!item.suggestion.trim() || item.suggestion.includes('\n')) {
        setError('A suggestion must be a single non-empty line.');
        return;
      }
      lines[item.lineIndex] = item.suggestion;
      next = lines.join('\n');
    }
    commit(
      next,
      suggestions.map((entry, i) => (i === index ? { ...entry, status: decision } : entry))
    );
    setNotice(
      decision === 'accepted'
        ? 'Suggestion accepted. Review the draft before saving.'
        : 'Suggestion rejected.'
    );
    setError('');
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Bullet copied.');
    } catch {
      setError('Clipboard access failed. Select and copy the text manually.');
    }
  }
  async function save() {
    setBusy(true);
    setError('');
    try {
      const response = await documentRequest(`/resumes/${resumeId}/versions`, {
        method: 'POST',
        body: {
          parentId: versionId,
          expectedHash: selected.data.version.contentHash,
          text: draft,
          label,
          changeSummary: summary
        }
      });
      setSaved(response.version);
      await client.invalidateQueries({ queryKey: ['studio-versions', resumeId] });
      setNotice('Saved as a new version. The original is unchanged.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function reanalyze() {
    const analysis = options.data.analyses.find((item) => item._id === analysisId);
    setBusy(true);
    setError('');
    try {
      const response = await documentRequest('/analyses', {
        method: 'POST',
        body: { resumeId, resumeVersionId: saved._id, jobId: analysis.jobId, consent }
      });
      setNotice('Analysis completed.');
      client.invalidateQueries({ queryKey: ['analysis-list'] });
      navigate(`/app/analysis?id=${response.analysis._id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (options.isPending)
    return (
      <main className="overview page-width" role="status">
        Loading studio…
      </main>
    );
  if (options.isError)
    return (
      <main className="overview page-width" role="alert">
        <p>Could not load the studio.</p>
        <button className="button secondary" onClick={() => options.refetch()}>
          Retry
        </button>
      </main>
    );
  const lines = selected.data?.version.text.split('\n') || [];
  const relatedAnalyses = options.data.analyses.filter(
    (item) => String(item.resumeId) === resumeId
  );
  return (
    <main className="overview page-width document-page studio-page">
      <div className="eyebrow">YOUR WORKSPACE / IMPROVEMENT STUDIO</div>
      <h1>Refine with care.</h1>
      <p>
        Suggestions are limited to conservative wording and formatting. You remain responsible for
        factual accuracy; never add experience you do not have.
      </p>
      <section className="panel document-panel studio-workspace">
        <div className="studio-workspace-heading">
          <div>
            <span className="eyebrow">YOUR EDITOR / PRIVATE WORKSPACE</span>
            <h2>Improve with intention.</h2>
          </div>
          <span className="studio-state">
            {dirty ? 'Unsaved changes' : saved ? 'Version saved' : 'Original preserved'}
          </span>
        </div>
        <p className="studio-provider">
          {options.data.config.external
            ? 'Gemini will receive the selected resume line, or up to five lines if you request multiple suggestions. Lines containing detected contact details are rejected, but other personal information may remain. Google’s free tier may use submitted content to improve products.'
            : 'Mock simulation: formatting suggestions are deterministic and not live AI.'}
        </p>
        {options.data.config.external && (
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />{' '}
            I consent to send the selected line or requested lines to Google Gemini.{' '}
            <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">
              Review Google terms
            </a>
            .
          </label>
        )}
        <label className="auth-field">
          Resume
          <select
            value={resumeId}
            disabled={busy}
            onChange={(event) => {
              if (!canDiscard()) return;
              setResumeId(event.target.value);
              resetVersion('');
              setAnalysisId('');
            }}
          >
            <option value="">Select a resume</option>
            {options.data.resumes.map((item) => (
              <option value={item._id} key={item._id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        {versions.isError && (
          <div role="alert">
            <p>Could not load versions.</p>
            <button className="button secondary" onClick={() => versions.refetch()}>
              Retry
            </button>
          </div>
        )}
        {versions.data && (
          <label className="auth-field">
            Original version
            <select
              value={versionId}
              disabled={busy}
              onChange={(event) => {
                if (canDiscard()) resetVersion(event.target.value);
              }}
            >
              <option value="">Select a version</option>
              {versions.data.items.map((item) => (
                <option value={item._id} key={item._id}>
                  {item.label || 'Original snapshot'} · {new Date(item.createdAt).toLocaleString()}
                </option>
              ))}
            </select>
          </label>
        )}
        {selected.isPending && versionId && <p role="status">Loading version…</p>}
        {selected.isError && (
          <div role="alert">
            <p>Could not load version.</p>
            <button className="button secondary" onClick={() => selected.refetch()}>
              Retry
            </button>
          </div>
        )}
        {selected.data && (
          <>
            <button
              className="button secondary"
              disabled={loaded || busy}
              onClick={() => {
                setDraft(selected.data.version.text);
                setLoaded(true);
                setNotice('Version loaded for editing.');
              }}
            >
              Load version into editor
            </button>
            <div className="studio-grid">
              <div className="studio-pane">
                <div className="studio-pane-header">
                  <h2>Original</h2>
                  <span>READ ONLY</span>
                </div>
                <pre className="studio-source">{selected.data.version.text}</pre>
                <label className="auth-field">
                  Line for suggestion
                  <select
                    value={lineIndex}
                    disabled={busy}
                    onChange={(event) => setLineIndex(event.target.value)}
                  >
                    <option value="">Select a line</option>
                    {lines.map((line, index) =>
                      line.trim() ? (
                        <option key={index} value={index}>
                          {line.slice(0, 120)}
                        </option>
                      ) : null
                    )}
                  </select>
                </label>
                <button
                  className="button secondary"
                  disabled={
                    busy ||
                    !loaded ||
                    lineIndex === '' ||
                    (options.data.config.external && !consent)
                  }
                  onClick={suggest}
                >
                  {busy ? 'Working…' : 'Suggest rewrite'}
                </button>
                <button
                  className="button secondary"
                  disabled={busy || !loaded || (options.data.config.external && !consent)}
                  onClick={suggestSeveral}
                >
                  {busy ? 'Working…' : 'Suggest improvements for up to 5 lines'}
                </button>
              </div>
              <div className="studio-pane">
                <div className="studio-pane-header">
                  <h2>Suggested resume</h2>
                  <span>YOUR EDITABLE DRAFT</span>
                </div>
                <label className="auth-field">
                  Editable resume
                  <textarea
                    rows={18}
                    maxLength={options.data.limits.resumeChars}
                    value={draft}
                    disabled={!loaded || busy}
                    onChange={(event) => commit(event.target.value, suggestions)}
                  />
                </label>
                <button className="button secondary" disabled={!past.length || busy} onClick={undo}>
                  Undo last change
                </button>
                <p className="studio-pane-note">
                  Changes stay in this draft until you save a new version.
                </p>
              </div>
            </div>
            {loaded && (
              <div className="studio-suggestions-heading">
                <div>
                  <span className="eyebrow">REVIEW / BEFORE YOU ACCEPT</span>
                  <h2>Suggestions</h2>
                </div>
                <span>{suggestions.length} in this session</span>
              </div>
            )}
            {loaded && !suggestions.length && (
              <p className="studio-empty">
                Select an original line and request a suggestion. Review every change for accuracy.
              </p>
            )}
            {suggestions.map((item, index) => (
              <SuggestionCard
                key={index}
                item={item}
                index={index}
                busy={busy}
                onDecide={decide}
                onCopy={copy}
                onEdit={(i, value) =>
                  commit(
                    draft,
                    suggestions.map((entry, entryIndex) =>
                      entryIndex === i ? { ...entry, suggestion: value, edited: true } : entry
                    )
                  )
                }
              />
            ))}
            <div className="review-block studio-save">
              <h2>Save a new version</h2>
              <label className="auth-field">
                Version name
                <input
                  maxLength={160}
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                />
              </label>
              <label className="auth-field">
                Change summary
                <input
                  maxLength={500}
                  value={summary}
                  onChange={(event) => setSummary(event.target.value)}
                />
              </label>
              <button
                className="button primary"
                disabled={busy || !draft.trim() || !label.trim()}
                onClick={save}
              >
                Save as new version
              </button>
              {saved && (
                <>
                  <p>
                    Saved: {saved.label}. <Link to="/app/versions">View versions</Link>
                  </p>
                  <label className="auth-field">
                    Re-analyze against the same job as
                    <select
                      value={analysisId}
                      onChange={(event) => setAnalysisId(event.target.value)}
                    >
                      <option value="">Select a previous analysis</option>
                      {relatedAnalyses.map((item) => (
                        <option value={item._id} key={item._id}>
                          {item.provider === 'mock' ? 'Mock simulation' : item.model} ·{' '}
                          {new Date(item.createdAt).toLocaleString()}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!relatedAnalyses.length && (
                    <p>No previous analysis for this resume was found.</p>
                  )}
                  <p>
                    The current saved job description is used; it may have changed since the earlier
                    analysis.
                  </p>
                  <button
                    className="button secondary"
                    disabled={busy || !analysisId || (options.data.config.external && !consent)}
                    onClick={reanalyze}
                  >
                    Re-analyze same job
                  </button>
                </>
              )}
            </div>
          </>
        )}
        {notice && <p role="status">{notice}</p>}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
      </section>
      <ResumeBuilder />
    </main>
  );
}
