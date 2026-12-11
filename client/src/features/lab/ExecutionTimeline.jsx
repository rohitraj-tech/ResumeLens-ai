const stages = [
  ['input_normalization', 'Input normalization'],
  ['cache_lookup', 'Analysis cache lookup'],
  ['queue_waiting', 'Queue waiting'],
  ['provider_request', 'AI provider request'],
  ['output_schema_validation', 'Schema validation'],
  ['evidence_verification', 'Evidence verification'],
  ['score_calculation', 'Score calculation'],
  ['analysis_persistence', 'Analysis persistence']
];

export function ExecutionTimeline({ executions }) {
  return (
    <section className="lab-panel">
      <div className="lab-section-heading">
        <div>
          <span className="eyebrow">EXECUTION TRACE / OWNER SCOPED</span>
          <h2>Application timeline</h2>
        </div>
        <button
          className="button secondary"
          disabled={executions.isFetching}
          onClick={() => executions.refetch()}
        >
          Refresh executions
        </button>
      </div>
      <p>
        Application events only, not model reasoning. Up to 20 of your recent executions are shown.
      </p>
      {executions.isPending ? (
        <p role="status">Loading executions…</p>
      ) : executions.isError ? (
        <div role="alert">
          <p>Could not load executions.</p>
          <button className="button secondary" onClick={() => executions.refetch()}>
            Retry
          </button>
        </div>
      ) : executions.data.executions.length === 0 ? (
        <p>No executions yet. Run an analysis to see its events here.</p>
      ) : (
        <div className="lab-traces">
          {executions.data.executions.map((execution) => (
            <details key={execution._id}>
              <summary>
                <span>
                  {new Date(execution.createdAt).toLocaleString()} ·{' '}
                  {execution.provider === 'mock' ? 'Mock simulation' : execution.provider} ·{' '}
                  {execution.status}
                </span>
                <strong>
                  {Number.isFinite(execution.durationMs)
                    ? `${execution.durationMs} ms`
                    : 'Duration unavailable'}
                </strong>
              </summary>
              <p>
                Correlation ID: {execution.correlationId || 'Unavailable'}
                {execution.errorCode ? ` · ${execution.errorCode}` : ''}
              </p>
              <div className="lab-event-list">
                {stages.map(([key, title]) => {
                  const events = (execution.events || []).filter((event) => event.stage === key);
                  return (
                    <div className="lab-event" key={key}>
                      <span>{title}</span>
                      <span>
                        {events.length ? (
                          events.map((event, index) => (
                            <strong key={index}>
                              {Number.isFinite(event.durationMs)
                                ? `${event.durationMs} ms`
                                : 'Unavailable'}{' '}
                              · {event.status}
                              {index < events.length - 1 ? ' / ' : ''}
                            </strong>
                          ))
                        ) : (
                          <small>Not recorded</small>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p>
                Cache lookup is not wired for analysis results. Queue waiting is recorded only for
                supported background attempts. Older traces may omit stages.
              </p>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
