import { useState } from 'react';

export function LoadReportImport() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  async function read(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setReport(null);
    if (file.size > 1048576) {
      setError('Choose a k6 summary JSON file smaller than 1 MB.');
      return;
    }
    try {
      const parsed = JSON.parse(await file.text());
      const metrics = parsed?.metrics;
      if (!metrics || typeof metrics !== 'object' || Array.isArray(metrics))
        throw new Error('Invalid summary');
      const get = (metric, key) => {
        const value = metrics[metric]?.values?.[key] ?? metrics[metric]?.[key];
        return Number.isFinite(value) ? value : null;
      };
      const rows = [
        ['Requests', get('http_reqs', 'count'), ''],
        ['Requests per second', get('http_reqs', 'rate'), '/s'],
        ['All-request p50', get('http_req_duration', 'p(50)'), ' ms'],
        ['All-request p95', get('http_req_duration', 'p(95)'), ' ms'],
        ['All-request p99', get('http_req_duration', 'p(99)'), ' ms']
      ].filter(([, value]) => value !== null);
      if (!rows.length) throw new Error('No supported metrics');
      setReport({ name: file.name, rows });
    } catch {
      setError('Could not read supported k6 summary metrics from this JSON file.');
    }
  }
  return (
    <div className="lab-import">
      <h3>Imported load-test summary</h3>
      <p>
        Optional: select a k6 summary-export JSON file. It stays in this browser and is not verified
        as a current system measurement. Request latency may include rejected requests and different
        endpoints.
      </p>
      <label className="button secondary">
        Import k6 summary
        <input className="sr-only" type="file" accept=".json,application/json" onChange={read} />
      </label>
      {error && <p role="alert">{error}</p>}
      {report && (
        <>
          <p>Imported file: {report.name}</p>
          <dl>
            {report.rows.map(([label, number, suffix]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {number}
                  {suffix}
                </dd>
              </div>
            ))}
          </dl>
          <button className="button text-button" onClick={() => setReport(null)}>
            Remove imported summary
          </button>
        </>
      )}
    </div>
  );
}
