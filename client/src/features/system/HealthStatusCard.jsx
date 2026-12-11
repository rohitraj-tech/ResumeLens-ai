import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, LoaderCircle, RefreshCw } from 'lucide-react';
import { getReadiness } from '@/services/systemApi';
export function HealthStatusCard() {
  const query = useQuery({
    queryKey: ['system', 'readiness'],
    queryFn: getReadiness,
    refetchInterval: 30_000
  });
  const ready = query.data?.status === 'ready';
  return (
    <aside className="panel health-card" aria-live="polite">
      <div className="health-title">
        {query.isPending ? (
          <LoaderCircle className="spin" size={19} />
        ) : ready ? (
          <CheckCircle2 className="success" size={19} />
        ) : (
          <AlertCircle className="warning" size={19} />
        )}
        <strong>
          {query.isPending ? 'Checking connection' : ready ? 'System ready' : 'System not ready'}
        </strong>
      </div>
      <p>
        {query.isPending
          ? 'Contacting the ResumeLens API…'
          : ready
            ? 'The API and MongoDB connection are available.'
            : query.error?.message || 'The API or database is currently unavailable.'}
      </p>
      <button
        className="button secondary full"
        disabled={query.isFetching}
        onClick={() => query.refetch()}
      >
        <RefreshCw className={query.isFetching ? 'spin' : ''} size={15} /> Check again
      </button>
    </aside>
  );
}
