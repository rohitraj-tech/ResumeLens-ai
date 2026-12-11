import { useQuery } from '@tanstack/react-query';
import { getReadiness } from '@/services/systemApi';
import { LoadReportImport } from './LoadReportImport';

export function SystemHealth({ executions }) {
  const readiness = useQuery({
    queryKey: ['lab-readiness'],
    queryFn: async () => {
      const start = performance.now();
      const data = await getReadiness();
      return { data, duration: Math.round((performance.now() - start) * 100) / 100 };
    },
    retry: false,
    staleTime: 30000
  });
  const items = executions.data?.executions;
  return (
    <section className="lab-panel">
      <div className="lab-section-heading">
        <div>
          <span className="eyebrow">SYSTEM / ACCESS BOUNDARIES</span>
          <h2>System health</h2>
        </div>
        <button
          className="button secondary"
          disabled={readiness.isFetching}
          onClick={() => readiness.refetch()}
        >
          Refresh health
        </button>
      </div>
      <div className="lab-health-grid">
        <div>
          <span>API / DATABASE</span>
          <strong>
            {readiness.isPending
              ? 'Checking…'
              : readiness.isError
                ? 'Unavailable'
                : readiness.data.data.status}
          </strong>
          <small>
            {readiness.isError ? 'Readiness check failed.' : 'Latest readiness response'}
          </small>
        </div>
        <div>
          <span>READINESS ROUND TRIP</span>
          <strong>{readiness.data ? `${readiness.data.duration} ms` : 'Unavailable'}</strong>
          <small>One browser-to-API sample, not p95</small>
        </div>
        <div>
          <span>YOUR RECENT EXECUTIONS</span>
          <strong>
            {items
              ? `${items.filter((item) => item.status === 'completed').length} completed / ${items.filter((item) => item.status === 'failed').length} failed`
              : 'Unavailable'}
          </strong>
          <small>Only the latest 20 owner-scoped records</small>
        </div>
      </div>
      <p>
        Queue depth, active jobs, global failure counts and administrative operational metrics are
        not exposed to this workspace. No production capacity is inferred from these checks.
      </p>
      <LoadReportImport />
    </section>
  );
}
