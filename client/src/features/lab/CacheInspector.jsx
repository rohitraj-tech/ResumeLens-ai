import { useState } from 'react';
import { documentRequest } from '@/features/documents/api';

export function CacheInspector({ report, running, onRefresh, canRun }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  async function clearCache() {
    if (!window.confirm('Clear your suggestion cache for future requests?')) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await documentRequest('/account/cache/clear', { method: 'POST', body: {} });
      setNotice('Suggestion cache cleared for future requests.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="lab-panel">
      <div className="lab-section-heading">
        <div>
          <span className="eyebrow">CACHE / MEASUREMENT BOUNDARY</span>
          <h2>Cache inspector</h2>
        </div>
        <button className="button secondary" disabled={running || !canRun} onClick={onRefresh}>
          Refresh synthetic measurements
        </button>
      </div>
      <p>
        These hit and miss counts come only from the most recent isolated mock experiment. The
        application analysis cache is not connected; live application cache statistics and avoided
        provider requests are not available.
      </p>
      {report ? (
        <div
          className="lab-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Synthetic cache measurements table"
        >
          <table className="lab-table">
            <thead>
              <tr>
                <th>Strategy</th>
                <th>Experiment cache</th>
                <th>Hits</th>
                <th>Misses</th>
                <th>Hit rate</th>
              </tr>
            </thead>
            <tbody>
              {report.results.map((row) => {
                const total = row.cacheHits + row.cacheMisses;
                return (
                  <tr key={`${row.strategy}-${row.cacheMode}`}>
                    <td>{row.strategy}</td>
                    <td>{row.cacheMode}</td>
                    <td>{row.cacheHits}</td>
                    <td>{row.cacheMisses}</td>
                    <td>
                      {total ? `${((100 * row.cacheHits) / total).toFixed(1)}%` : 'Unavailable'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No experiment measurements yet. Run the mock benchmark to collect them.</p>
      )}
      <div className="lab-cache-action">
        <div>
          <strong>Your suggestion cache</strong>
          <p>
            Clears only your suggestion cache for future requests. In-flight records may remain
            until expiry.
          </p>
        </div>
        <button className="button secondary" disabled={busy} onClick={clearCache}>
          {busy ? 'Clearing…' : 'Clear suggestion cache'}
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
