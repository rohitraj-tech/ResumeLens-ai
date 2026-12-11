import { useQuery } from '@tanstack/react-query';
import { ArrowRight, FileSearch, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { documentRequest } from '@/features/documents/api';
import { HealthStatusCard } from './HealthStatusCard';
import { OverviewInsights, VersionActivity } from './OverviewInsights';
import './dashboard.css';

export function HomePage() {
  const { session } = useAuth();
  const history = useQuery({
    queryKey: ['analysis-list', 1],
    queryFn: () => documentRequest('/analyses?page=1&limit=10'),
    staleTime: 30000,
    retry: false
  });
  const latest = history.data?.items[0];
  const detail = useQuery({
    queryKey: ['analysis-detail', latest?._id],
    queryFn: () => documentRequest(`/analyses/${latest._id}`),
    enabled: Boolean(latest),
    staleTime: 30000,
    retry: false
  });
  const versions = useQuery({
    queryKey: ['versions', latest?.resumeId, 'overview'],
    queryFn: () => documentRequest(`/resumes/${latest.resumeId}/versions?page=1&limit=50`),
    enabled: Boolean(latest?.resumeId),
    staleTime: 30000,
    retry: false
  });
  const score = latest?.scoring;
  return (
    <main className="overview page-width workspace-overview">
      <div className="eyebrow">
        YOUR WORKSPACE <span> / </span> OVERVIEW
      </div>
      <div className="overview-heading dashboard-heading">
        <div>
          <h1>Welcome to your workspace.</h1>
          <p>Good to see you, {session.data.user.name}. Your next step starts here.</p>
        </div>
        <Link className="button primary" to="/app/analysis">
          <Plus size={16} /> New analysis
        </Link>
      </div>
      {history.isPending && <p role="status">Loading your workspace…</p>}
      {history.isError && (
        <section className="panel document-panel" role="alert">
          <p>Could not load analyses.</p>
          <button className="button secondary" onClick={() => history.refetch()}>
            Retry
          </button>
        </section>
      )}
      {history.data && !latest && (
        <section className="panel dashboard-onboarding">
          <div className="empty-icon">
            <FileSearch size={25} />
          </div>
          <span className="eyebrow">A FRESH START</span>
          <h2>Your analysis journey starts here.</h2>
          <p>Save a resume and job description, then review their evidence in Analysis.</p>
          <Link className="button primary" to="/app/prepare">
            Prepare inputs <ArrowRight size={15} />
          </Link>
        </section>
      )}
      {latest && (
        <>
          <p className="dashboard-context">
            {latest.provider === 'mock'
              ? 'MOCK SIMULATION · NOT LIVE AI'
              : `PROVIDER · ${latest.provider}`}{' '}
            <span> / </span> Latest analysis {new Date(latest.createdAt).toLocaleDateString()}
          </p>
          <div className="dashboard-metrics">
            <section className="dashboard-metric">
              <span>LATEST ESTIMATED JOB MATCH</span>
              <strong>{score?.total == null ? '—' : `${score.total}%`}</strong>
              <small>
                {score?.total == null
                  ? 'Score unavailable'
                  : `Scoring ${score.version} · not an ATS score or hiring probability`}
              </small>
            </section>
            <section className="dashboard-metric">
              <span>REQUIRED SKILL COVERAGE</span>
              <strong>
                {score?.components?.required?.value == null
                  ? '—'
                  : `${score.components.required.value}%`}
              </strong>
              <small>
                {score?.requiredCount
                  ? `${score.requiredCount} distinct required skills`
                  : 'No required skill coverage available'}
              </small>
            </section>
            <section className="dashboard-metric">
              <span>RESUME VERSIONS</span>
              <strong>
                {versions.isPending
                  ? '…'
                  : versions.isError
                    ? '—'
                    : `${versions.data.items.length}${versions.data.items.length === 50 ? '+' : ''}`}
              </strong>
              <small>
                {versions.isError
                  ? 'Could not load versions'
                  : 'Latest analysis resume · up to 50 shown'}
              </small>
            </section>
          </div>
          <div className="dashboard-grid">
            <section className="dashboard-panel dashboard-recent">
              <div className="dashboard-panel-heading">
                <div>
                  <span className="eyebrow">YOUR WORK / 01</span>
                  <h2>Recent analyses</h2>
                </div>
                <Link className="text-link" to="/app/history">
                  View history <ArrowRight size={14} />
                </Link>
              </div>
              <div className="dashboard-rows">
                {history.data.items.slice(0, 5).map((item) => (
                  <Link
                    className="dashboard-row"
                    key={item._id}
                    to={`/app/analysis?id=${item._id}`}
                  >
                    <span>
                      <strong>{item.jobTitle || 'Saved analysis'}</strong>
                      <small>
                        {item.company ||
                          (item.provider === 'mock' ? 'Mock simulation' : item.model)}{' '}
                        · {new Date(item.createdAt).toLocaleDateString()}
                      </small>
                    </span>
                    <b>{item.scoring?.total == null ? '—' : `${item.scoring.total}%`}</b>
                    <ArrowRight size={15} />
                  </Link>
                ))}
              </div>
            </section>
            <VersionActivity versions={versions} />
            <OverviewInsights detail={detail} latest={latest} />
          </div>
        </>
      )}
      <div className="dashboard-bottom">
        <section className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <span className="eyebrow">KEEP MOVING</span>
              <h2>Quick actions</h2>
            </div>
          </div>
          <div className="dashboard-actions">
            <Link to="/app/prepare">
              Prepare inputs <ArrowRight size={14} />
            </Link>
            <Link to="/app/resumes">
              Resume library <ArrowRight size={14} />
            </Link>
            <Link to="/app/studio">
              Improvement studio <ArrowRight size={14} />
            </Link>
          </div>
        </section>
        <section className="dashboard-panel dashboard-health">
          <span className="eyebrow">CONNECTION STATUS</span>
          <HealthStatusCard />
        </section>
      </div>
    </main>
  );
}
