import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { documentRequest } from '@/features/documents/api';
import { VersionTimeline } from './VersionTimeline';
import { VersionComparison } from './VersionComparison';
import './versions.css';

export function VersionsPage() {
  const client = useQueryClient();
  const [resumeId, setResumeId] = useState('');
  const [versionId, setVersionId] = useState('');
  const [compareId, setCompareId] = useState('');
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const resumes = useQuery({
    queryKey: ['version-resumes'],
    queryFn: () => documentRequest('/resumes?limit=50'),
    retry: false,
    staleTime: 30000
  });
  const versions = useQuery({
    queryKey: ['versions', resumeId, page],
    queryFn: () => documentRequest(`/resumes/${resumeId}/versions?page=${page}&limit=20`),
    enabled: Boolean(resumeId),
    retry: false
  });
  const selected = useQuery({
    queryKey: ['version', resumeId, versionId],
    queryFn: () => documentRequest(`/resumes/${resumeId}/versions/${versionId}`),
    enabled: Boolean(resumeId && versionId),
    retry: false
  });
  const comparison = useQuery({
    queryKey: ['version', resumeId, compareId],
    queryFn: () => documentRequest(`/resumes/${resumeId}/versions/${compareId}`),
    enabled: Boolean(resumeId && compareId),
    retry: false
  });
  function selectVersion(id) {
    setVersionId(id);
    if (id === compareId) setCompareId('');
    setLabel('');
    setError('');
    setNotice('');
  }
  async function mutate(action) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (action === 'rename')
        await documentRequest(`/resumes/${resumeId}/versions/${versionId}`, {
          method: 'PATCH',
          body: { label }
        });
      if (action === 'restore') {
        if (
          !window.confirm('Restore this snapshot as a new version? The original remains unchanged.')
        )
          return;
        const response = await documentRequest(
          `/resumes/${resumeId}/versions/${versionId}/restore`,
          {
            method: 'POST',
            body: {
              expectedHash: selected.data.version.contentHash,
              label: label || 'Restored version'
            }
          }
        );
        setVersionId(response.version._id);
        setPage(1);
      }
      if (action === 'delete') {
        if (!window.confirm('Delete this eligible version? This cannot be undone.')) return;
        await documentRequest(`/resumes/${resumeId}/versions/${versionId}`, { method: 'DELETE' });
        setVersionId('');
      }
      await client.invalidateQueries({ queryKey: ['versions', resumeId] });
      await client.invalidateQueries({ queryKey: ['version', resumeId] });
      await client.invalidateQueries({ queryKey: ['studio-versions', resumeId] });
      setNotice(
        action === 'restore'
          ? 'Restored as a new child version. The original resume remains unchanged.'
          : action === 'rename'
            ? 'Version renamed.'
            : 'Version deleted.'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (resumes.isPending)
    return (
      <main className="overview page-width" role="status">
        Loading resumes…
      </main>
    );
  if (resumes.isError)
    return (
      <main className="overview page-width" role="alert">
        <p>Could not load resumes.</p>
        <button className="button secondary" onClick={() => resumes.refetch()}>
          Retry
        </button>
      </main>
    );
  return (
    <main className="overview page-width document-page versions-page">
      <div className="eyebrow">YOUR WORKSPACE / VERSIONS</div>
      <h1>Your resume versions.</h1>
      <p>
        Review immutable snapshots, compare changes and restore a previous snapshot as a new
        version.
      </p>
      <section className="panel document-panel versions-workspace">
        <label className="auth-field">
          Resume
          <select
            value={resumeId}
            disabled={busy}
            onChange={(event) => {
              setResumeId(event.target.value);
              setVersionId('');
              setCompareId('');
              setPage(1);
            }}
          >
            <option value="">Select a resume</option>
            {resumes.data.items.map((item) => (
              <option key={item._id} value={item._id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        {!resumes.data.items.length && (
          <p>
            No resumes saved yet. <Link to="/app/prepare">Prepare a resume</Link> to create your
            first version.
          </p>
        )}
        {versions.isPending && resumeId && <p role="status">Loading versions…</p>}
        {versions.isError && (
          <div role="alert">
            <p>Could not load versions.</p>
            <button className="button secondary" onClick={() => versions.refetch()}>
              Retry
            </button>
          </div>
        )}
        {versions.data && (
          <>
            <VersionTimeline
              items={versions.data.items}
              selectedId={versionId}
              onSelect={selectVersion}
              busy={busy}
            />
            <div className="version-selects">
              <label className="auth-field">
                Version
                <select
                  value={versionId}
                  disabled={busy}
                  onChange={(event) => selectVersion(event.target.value)}
                >
                  <option value="">Select a version</option>
                  {selected.data && !versions.data.items.some((item) => item._id === versionId) && (
                    <option value={versionId}>
                      {selected.data.version.label || 'Original snapshot'} ·{' '}
                      {new Date(selected.data.version.createdAt).toLocaleString()}
                    </option>
                  )}
                  {versions.data.items.map((item) => (
                    <option key={item._id} value={item._id}>
                      {item.label || 'Original snapshot'} ·{' '}
                      {new Date(item.createdAt).toLocaleString()}
                    </option>
                  ))}
                </select>
              </label>
              <label className="auth-field">
                Compare with
                <select
                  value={compareId}
                  disabled={busy}
                  onChange={(event) => setCompareId(event.target.value)}
                >
                  <option value="">No comparison</option>
                  {comparison.data &&
                    !versions.data.items.some((item) => item._id === compareId) && (
                      <option value={compareId}>
                        {comparison.data.version.label || 'Original snapshot'} ·{' '}
                        {new Date(comparison.data.version.createdAt).toLocaleString()}
                      </option>
                    )}
                  {versions.data.items
                    .filter((item) => item._id !== versionId)
                    .map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.label || 'Original snapshot'} ·{' '}
                        {new Date(item.createdAt).toLocaleString()}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <div className="document-actions">
              <button
                className="button secondary"
                disabled={busy || page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <span>Page {page}</span>
              <button
                className="button secondary"
                disabled={busy || versions.data.items.length < 20}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          </>
        )}
        {selected.isPending && versionId && <p role="status">Loading version…</p>}
        {comparison.isPending && compareId && <p role="status">Loading comparison version…</p>}
        {(selected.isError || comparison.isError) && (
          <div role="alert">
            <p>Could not load a version.</p>
            <button
              className="button secondary"
              onClick={() => {
                if (selected.isError) selected.refetch();
                if (comparison.isError) comparison.refetch();
              }}
            >
              Retry version
            </button>
          </div>
        )}
        {selected.data && (
          <>
            <div className="version-selected">
              <h2>{selected.data.version.label || 'Original snapshot'}</h2>
              <p>
                Created {new Date(selected.data.version.createdAt).toLocaleString()} ·{' '}
                {selected.data.version.changeSummary || 'Saved snapshot'}
              </p>
              <p>Parent: {selected.data.version.parentVersion || 'None'}</p>
              <label className="auth-field">
                Version name
                <input
                  maxLength={160}
                  disabled={busy}
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder={selected.data.version.label || 'Original snapshot'}
                />
              </label>
              <div className="document-actions">
                <button
                  className="button secondary"
                  disabled={busy || !label.trim()}
                  onClick={() => mutate('rename')}
                >
                  Rename
                </button>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => mutate('restore')}
                >
                  Restore as new version
                </button>
                <button
                  className="button text-button"
                  disabled={busy}
                  onClick={() => mutate('delete')}
                >
                  Delete version
                </button>
              </div>
              <p>Associated analyses: {selected.data.analyses.length}</p>
              <pre>{selected.data.version.text}</pre>
            </div>
            {comparison.data && (
              <VersionComparison
                key={`${versionId}:${compareId}`}
                selected={selected.data}
                comparison={comparison.data}
              />
            )}
          </>
        )}
        {notice && <p role="status">{notice}</p>}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
