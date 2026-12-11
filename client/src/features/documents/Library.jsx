import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { documentRequest } from './api';

export function Library({ type }) {
  const resumes = type === 'resumes';
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const list = useQuery({
    queryKey: [type, page],
    queryFn: () => documentRequest(`/${type}?page=${page}&limit=20`),
    retry: false
  });
  const limits = useQuery({
    queryKey: ['document-limits'],
    queryFn: () => documentRequest('/document-limits'),
    retry: false
  });
  async function open(id) {
    setError('');
    setBusy(true);
    try {
      const result = await documentRequest(`/${type}/${id}`);
      setSelected(resumes ? result.resume : result.job);
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    setError('');
    try {
      const body = resumes
        ? { name: selected.name, text: selected.text }
        : {
            title: selected.title,
            company: selected.company,
            description: selected.description,
            preferredSkills:
              typeof selected.preferredSkills === 'string'
                ? selected.preferredSkills
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean)
                : selected.preferredSkills
          };
      const result = await documentRequest(`/${type}/${selected._id}`, { method: 'PUT', body });
      setSelected(resumes ? result.resume : result.job);
      setEditing(false);
      setNotice('Changes saved.');
      client.invalidateQueries({ queryKey: [type] });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!window.confirm(`Delete this ${resumes ? 'resume and its versions' : 'job description'}?`))
      return;
    setBusy(true);
    setError('');
    try {
      await documentRequest(`/${type}/${selected._id}`, { method: 'DELETE' });
      setSelected(null);
      setNotice('Item removed.');
      client.invalidateQueries({ queryKey: [type] });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  function field(key, value) {
    setSelected((current) => ({ ...current, [key]: value }));
  }
  return (
    <main className="overview page-width document-page">
      <div className="eyebrow">YOUR WORKSPACE / LIBRARY</div>
      <h1>{resumes ? 'Resume library' : 'Job descriptions'}</h1>
      <p>Your saved {resumes ? 'resume content' : 'opportunities'} stays in your workspace.</p>
      <div className="library-layout">
        <section className="panel document-panel">
          <h2>Saved {resumes ? 'resumes' : 'jobs'}</h2>
          {list.isPending && <p role="status">Loading…</p>}
          {list.isError && (
            <div role="alert">
              <p>Could not load your library.</p>
              <button className="button secondary" onClick={() => list.refetch()}>
                Retry
              </button>
            </div>
          )}
          {list.data?.items.length === 0 && <p>No items on this page yet.</p>}
          {list.data?.items.map((item) => (
            <button className="library-item" key={item._id} onClick={() => open(item._id)}>
              <strong>{resumes ? item.name : item.title}</strong>
              <span>{resumes ? 'Resume' : item.company}</span>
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
              disabled={!list.data || list.data.items.length < 20}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </section>
        <section className="panel document-panel">
          {!selected ? (
            <>
              <h2>Select an item</h2>
              <p>Choose an item to view, edit or remove it.</p>
            </>
          ) : (
            <>
              <h2>{editing ? 'Edit item' : 'Item details'}</h2>
              {resumes ? (
                <>
                  <label className="auth-field">
                    Name
                    <input
                      disabled={!editing}
                      maxLength={160}
                      value={selected.name}
                      onChange={(e) => field('name', e.target.value)}
                    />
                  </label>
                  <label className="auth-field">
                    Resume text
                    <textarea
                      disabled={!editing}
                      maxLength={limits.data?.resumeChars}
                      rows={14}
                      value={selected.text}
                      onChange={(e) => field('text', e.target.value)}
                    />
                  </label>
                  <p>Detected sections: {selected.sections?.join(', ') || 'None'}</p>
                </>
              ) : (
                <>
                  <label className="auth-field">
                    Job title
                    <input
                      disabled={!editing}
                      maxLength={160}
                      value={selected.title}
                      onChange={(e) => field('title', e.target.value)}
                    />
                  </label>
                  <label className="auth-field">
                    Company
                    <input
                      disabled={!editing}
                      maxLength={160}
                      value={selected.company}
                      onChange={(e) => field('company', e.target.value)}
                    />
                  </label>
                  <label className="auth-field">
                    Description
                    <textarea
                      disabled={!editing}
                      maxLength={limits.data?.jobChars}
                      rows={12}
                      value={selected.description}
                      onChange={(e) => field('description', e.target.value)}
                    />
                  </label>
                  <label className="auth-field">
                    Preferred skills
                    <input
                      disabled={!editing}
                      value={
                        Array.isArray(selected.preferredSkills)
                          ? selected.preferredSkills.join(', ')
                          : selected.preferredSkills
                      }
                      onChange={(e) => field('preferredSkills', e.target.value)}
                    />
                  </label>
                </>
              )}
              <div className="document-actions">
                {editing ? (
                  <>
                    <button className="button primary" disabled={busy} onClick={save}>
                      Save changes
                    </button>
                    <button
                      className="button secondary"
                      disabled={busy}
                      onClick={() => open(selected._id)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    className="button secondary"
                    disabled={busy}
                    onClick={() => setEditing(true)}
                  >
                    Edit
                  </button>
                )}
                <button className="button text-button" disabled={busy} onClick={remove}>
                  Delete
                </button>
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="auth-error">
              {error}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
        </section>
      </div>
    </main>
  );
}
