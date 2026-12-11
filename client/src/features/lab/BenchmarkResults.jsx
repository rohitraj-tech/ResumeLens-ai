const percent = (value) => (value == null ? 'Unavailable' : `${(value * 100).toFixed(1)}%`);
const value = (number, suffix = '') => (number == null ? 'Unavailable' : `${number}${suffix}`);

export function BenchmarkResults({ report, onExport }) {
  const maxLatency = Math.max(0, ...report.results.map((row) => row.p50Ms ?? 0));
  return (
    <>
      <section className="lab-panel">
        <div className="lab-section-heading">
          <div>
            <span className="eyebrow">MEASUREMENTS / SYNTHETIC MOCK</span>
            <h2>Mock benchmark results</h2>
          </div>
          <div className="lab-actions">
            <button className="button secondary" onClick={() => onExport('json')}>
              Export JSON
            </button>
            <button className="button secondary" onClick={() => onExport('csv')}>
              Export CSV
            </button>
          </div>
        </div>
        <p>
          Measured in-process on the application server, using fictional inputs and an isolated
          experiment cache. Warm-up calls count toward mock-provider calls but not sample latency;
          p95 needs at least 20 samples. This is not a live-provider or application-cache benchmark.
        </p>
        <div className="lab-latency-chart" aria-label="Median latency by benchmark configuration">
          {report.results.map((row) => (
            <div key={`${row.strategy}-${row.cacheMode}`}>
              <span>
                {row.strategy} · {row.cacheMode}
              </span>
              {row.p50Ms == null ? (
                <span>Not measured</span>
              ) : (
                <meter
                  min="0"
                  max={maxLatency || 1}
                  value={row.p50Ms}
                  aria-label={`${row.strategy} ${row.cacheMode} median latency`}
                />
              )}
              <strong>{value(row.p50Ms, ' ms')}</strong>
            </div>
          ))}
        </div>
        <p>
          Bars show measured p50 values rounded by the benchmark; a rounded zero is not
          instantaneous work.
        </p>
        <p className="lab-scroll-hint">Scroll the table horizontally to see all measurements.</p>
        <div
          className="lab-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Benchmark measurements table"
        >
          <table className="lab-table">
            <thead>
              <tr>
                <th>Strategy</th>
                <th>Cache</th>
                <th>Mock calls</th>
                <th>Hits / misses</th>
                <th>p50</th>
                <th>p95</th>
                <th>Retries</th>
                <th>Tokens in / out</th>
                <th>Failures</th>
              </tr>
            </thead>
            <tbody>
              {report.results.map((row) => (
                <tr key={`${row.strategy}-${row.cacheMode}`}>
                  <td>{row.strategy}</td>
                  <td>{row.cacheMode}</td>
                  <td>{row.providerCalls}</td>
                  <td>
                    {row.cacheHits} / {row.cacheMisses}
                  </td>
                  <td>{value(row.p50Ms, ' ms')}</td>
                  <td>{row.p95Ms == null ? 'Not enough samples' : `${row.p95Ms} ms`}</td>
                  <td>{value(row.retryCount)}</td>
                  <td>
                    {value(row.inputTokens)} / {value(row.outputTokens)}
                  </td>
                  <td>{row.validationFailures + row.otherFailures}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          External AI API calls: 0 for this mock-only experiment. Queue wait is unavailable because
          the experiment does not use the queue.
        </p>
      </section>
      <section className="lab-panel">
        <div className="lab-section-heading">
          <div>
            <span className="eyebrow">QUALITY / FICTIONAL FIXTURES</span>
            <h2>Synthetic mock evaluation</h2>
          </div>
          <span className="lab-badge">NOT A LIVE MODEL</span>
        </div>
        <p>
          These checks cover this small fixture set only; they do not establish real-world accuracy.
        </p>
        <div className="lab-stats">
          <div>
            <strong>{percent(report.evaluation.precision)}</strong>
            <span>Precision</span>
          </div>
          <div>
            <strong>{percent(report.evaluation.recall)}</strong>
            <span>Recall</span>
          </div>
          <div>
            <strong>
              {report.evaluation.evidenceVerified} / {report.evaluation.evidenceTotal}
            </strong>
            <span>Evidence offsets verified</span>
          </div>
        </div>
        <p>
          Malformed output rejected: {report.evaluation.malformedRejected ? 'yes' : 'no'} ·
          Unsupported evidence rejected:{' '}
          {report.evaluation.unsupportedEvidenceRejected ? 'yes' : 'no'}
        </p>
        <div
          className="lab-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Synthetic evaluation table"
        >
          <table className="lab-table">
            <thead>
              <tr>
                <th>Fixture</th>
                <th>Expected direct matches</th>
                <th>Observed direct matches</th>
              </tr>
            </thead>
            <tbody>
              {report.evaluation.cases.map((item) => (
                <tr key={item.name}>
                  <td>{item.name}</td>
                  <td>{item.expected.join(', ') || 'none'}</td>
                  <td>{item.predicted.join(', ') || 'none'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
