import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { documentRequest } from '@/features/documents/api';

const base = import.meta.env.VITE_API_URL || '/api/v1';
export function HistoryPage() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState('newest');
  const [status, setStatus] = useState('completed');
  const [selected, setSelected] = useState([]);
  const [comparison, setComparison] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const params = new URLSearchParams({ page: String(page), limit: '10', sort, status });
  if (search.trim()) params.set('search', search.trim());
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const history = useQuery({
    queryKey: ['history', params.toString()],
    queryFn: () => documentRequest(`/analyses?${params}`),
    retry: false
  });
  const config = useQuery({
    queryKey: ['analysis-config'],
    queryFn: () => documentRequest('/analysis/config'),
    retry: false
  });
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
  async function remove(item) {
    if (
      !window.confirm(
        status === 'failed'
          ? 'Delete this failed execution?'
          : 'Delete this analysis and its stored snapshots?'
      )
    )
      return;
    await perform(async () => {
      await documentRequest(
        `/${status === 'failed' ? 'analysis-failures' : 'analyses'}/${item._id}`,
        { method: 'DELETE' }
      );
      await client.invalidateQueries();
      setSelected((ids) => ids.filter((id) => id !== item._id));
      setComparison(null);
    });
  }
  async function rerun(item) {
    const consent = config.data?.external
      ? window.confirm(
          'Send the saved resume and job description to the configured external AI provider?'
        )
      : false;
    if (config.data?.external && !consent) return;
    await perform(async () => {
      const result = await documentRequest('/analyses', {
        method: 'POST',
        body: {
          resumeId: item.resumeId,
          jobId: item.jobId,
          ...(item.resumeVersionId ? { resumeVersionId: item.resumeVersionId } : {}),
          consent
        }
      });
      await client.invalidateQueries();
      navigate(`/app/analysis?id=${result.analysis._id}`);
    });
  }
  async function compare() {
    await perform(async () =>
      setComparison(
        await documentRequest(`/analysis-comparisons?first=${selected[0]}&second=${selected[1]}`)
      )
    );
  }
  const change = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };
  return (
    <main className="overview page-width document-page">
      <div className="eyebrow">WORKSPACE / HISTORY & REPORTS</div>
      <h1>Analysis history.</h1>
      <p>
        Browse analyses and download completed results. Search matches the beginning of the job
        title or company for new analyses.
      </p>
      <section className="panel document-panel">
        <div className="history-filters">
          <label>
            Status
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setSort('newest');
                setPage(1);
                setSelected([]);
                setComparison(null);
              }}
            >
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
            </select>
          </label>
          <label>
            Company or job title
            <input value={search} onChange={change(setSearch)} maxLength={100} />
          </label>
          <label>
            From (UTC)
            <input type="date" value={from} onChange={change(setFrom)} />
          </label>
          <label>
            To (UTC)
            <input type="date" value={to} onChange={change(setTo)} />
          </label>
          <label>
            Sort
            <select value={sort} onChange={change(setSort)}>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              {status === 'completed' && <option value="score_high">Score high to low</option>}
              {status === 'completed' && <option value="score_low">Score low to high</option>}
            </select>
          </label>
        </div>
        <p>
          Older analyses and failures may not have job title or company snapshots. Failed attempts
          have no report or score.
        </p>
        {error && <p role="alert">{error}</p>}
        {history.isPending && <p role="status">Loading history…</p>}
        {history.isError && (
          <p role="alert">
            Could not load history. <button onClick={() => history.refetch()}>Retry</button>
          </p>
        )}
        {history.data && !history.data.items.length && <p>No analyses match these filters.</p>}
        {history.data?.items.map((item) => (
          <article className="history-item" key={item._id}>
            {status === 'completed' && (
              <label>
                <input
                  type="checkbox"
                  checked={selected.includes(item._id)}
                  disabled={!selected.includes(item._id) && selected.length >= 2}
                  onChange={(event) => {
                    setSelected((ids) =>
                      event.target.checked
                        ? [...ids, item._id]
                        : ids.filter((id) => id !== item._id)
                    );
                    setComparison(null);
                  }}
                />{' '}
                Select for comparison
              </label>
            )}
            <h2>
              {item.jobTitle || 'Job title unavailable'} · {item.company || 'Company unavailable'}
            </h2>
            <p>
              {new Date(item.createdAt).toLocaleString()} ·{' '}
              {item.provider === 'mock' ? 'Mock simulation' : item.provider} ·{' '}
              {status === 'failed'
                ? `Failed: ${item.errorCode || 'unknown error'}`
                : item.scoring?.total == null
                  ? 'Score unavailable'
                  : `${item.scoring.total}% estimated match`}
            </p>
            <div className="history-actions">
              {status === 'completed' && (
                <>
                  <Link className="button secondary" to={`/app/analysis?id=${item._id}`}>
                    Open report
                  </Link>
                  <a className="button secondary" href={`${base}/analyses/${item._id}/report/pdf`}>
                    PDF
                  </a>
                  <a className="button secondary" href={`${base}/analyses/${item._id}/report/csv`}>
                    Skill CSV
                  </a>
                  <a className="button secondary" href={`${base}/analyses/${item._id}/report/json`}>
                    JSON
                  </a>
                </>
              )}
              <button
                className="button secondary"
                disabled={
                  busy || config.isPending || config.isError || !item.resumeId || !item.jobId
                }
                onClick={() => rerun(item)}
              >
                Re-run
              </button>
              <button className="button secondary" disabled={busy} onClick={() => remove(item)}>
                Delete
              </button>
            </div>
          </article>
        ))}
        <div className="history-actions">
          <button
            className="button secondary"
            disabled={page <= 1 || history.isPending}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>Page {page}</span>
          <button
            className="button secondary"
            disabled={!history.data || page * 10 >= history.data.total}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
          {status === 'completed' && (
            <button
              className="button secondary"
              disabled={selected.length !== 2 || busy}
              onClick={compare}
            >
              Compare selected
            </button>
          )}
        </div>
        {comparison && (
          <p role="status">
            {comparison.compatible
              ? `Score difference: ${comparison.difference > 0 ? '+' : ''}${comparison.difference} points.`
              : comparison.reason}
          </p>
        )}
      </section>
    </main>
  );
}
