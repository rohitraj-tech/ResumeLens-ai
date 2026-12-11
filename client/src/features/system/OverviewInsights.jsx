import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { sortRecommendations } from '@/features/analysis/recommendations';
import { ResumeGaps } from '@/features/analysis/ResumeGaps';
const VersionChart = lazy(() => import('./VersionChart'));

function PanelHeading({ label, title, to, action }) {
  return (
    <div className="dashboard-panel-heading">
      <div>
        <span className="eyebrow">{label}</span>
        <h2>{title}</h2>
      </div>
      <Link className="text-link" to={to}>
        {action} <ArrowRight size={14} />
      </Link>
    </div>
  );
}

export function VersionActivity({ versions }) {
  const items = versions.data?.items || [];
  const counts = new Map();
  for (const item of items) {
    const day = item.createdAt?.slice(0, 10);
    if (day) counts.set(day, (counts.get(day) || 0) + 1);
  }
  const chart = [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));
  return (
    <section className="dashboard-panel dashboard-version">
      <PanelHeading
        label="VERSION ACTIVITY / 02"
        title="Resume evolution"
        to="/app/versions"
        action="View versions"
      />
      {versions.isPending && <p role="status">Loading versions…</p>}
      {versions.isError && (
        <div role="alert">
          <p>Could not load versions for this resume.</p>
          <button className="button secondary" onClick={() => versions.refetch()}>
            Retry
          </button>
        </div>
      )}
      {versions.data &&
        (items.length ? (
          <>
            <p>Saved versions for the resume in your latest analysis. Showing up to 50.</p>
            <div
              className="dashboard-chart"
              role="img"
              aria-label={`Saved version activity: ${chart.map(({ date, count }) => `${date}: ${count}`).join(', ')}`}
            >
              <Suspense fallback={<p>Loading chart…</p>}>
                <VersionChart data={chart} />
              </Suspense>
            </div>
            <small>Counts by creation date (UTC), not a comparison of job-match scores.</small>
          </>
        ) : (
          <p>No saved versions for this resume yet. Create one in the Improvement Studio.</p>
        ))}
    </section>
  );
}

export function OverviewInsights({ detail, latest }) {
  if (detail.isPending)
    return (
      <section className="dashboard-panel dashboard-wide" role="status">
        Loading analysis insights…
      </section>
    );
  if (detail.isError)
    return (
      <section className="dashboard-panel dashboard-wide" role="alert">
        <p>Could not load analysis insights.</p>
        <button className="button secondary" onClick={() => detail.refetch()}>
          Retry
        </button>
      </section>
    );
  const result = detail.data.analysis.result;
  const requirements = result.requirements || [];
  const recommendations = sortRecommendations(result.recommendations || []);
  const source = detail.data.analysis.resumeSnapshot || '';
  const evidence = requirements.filter(
    ({ evidence: item }) =>
      item &&
      Number.isInteger(item.start) &&
      Number.isInteger(item.end) &&
      item.start >= 0 &&
      item.end <= source.length &&
      source.slice(item.start, item.end) === item.quote
  );
  const analysisLink = `/app/analysis?id=${latest._id}`;
  return (
    <>
      <section className="dashboard-panel">
        <PanelHeading
          label="REQUIREMENTS / 03"
          title="Skill intelligence"
          to="/app/skills"
          action="Explore skills"
        />
        {requirements.length ? (
          <div className="dashboard-table">
            <div className="dashboard-table-head">
              <span>SKILL</span>
              <span>TYPE</span>
              <span>MATCH</span>
            </div>
            {requirements.slice(0, 5).map((item, index) => (
              <div className="dashboard-table-row" key={`${item.skill}-${index}`}>
                <strong>{item.skill}</strong>
                <span>{item.importance}</span>
                <span className={`dashboard-status status-${item.match}`}>{item.match}</span>
              </div>
            ))}
          </div>
        ) : (
          <p>No requirements identified for this analysis.</p>
        )}
      </section>
      <section className="dashboard-panel">
        <PanelHeading
          label="YOUR NEXT STEPS / 04"
          title="Priority improvements"
          to={analysisLink}
          action="View analysis"
        />
        <ResumeGaps requirements={requirements} analysisLink={analysisLink} limit={5} />
        {recommendations.length ? (
          <ol className="dashboard-tasks">
            {recommendations.slice(0, 3).map((item, index) => (
              <li key={index}>
                <span>{item.priority} priority</span>
                <p>{item.text}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p>No recommendations were generated for this analysis.</p>
        )}
        <Link className="text-link" to="/app/studio">
          Open Improvement Studio <ArrowRight size={14} />
        </Link>
      </section>
      <section className="dashboard-panel dashboard-wide">
        <PanelHeading
          label="SOURCE TEXT / 05"
          title="Evidence feed"
          to={analysisLink}
          action="Open analysis"
        />
        {evidence.length ? (
          <div className="dashboard-evidence">
            {evidence.slice(0, 3).map((item, index) => (
              <article key={`${item.skill}-${index}`}>
                <span>
                  {item.skill} · {item.match}
                </span>
                <p>“{item.evidence.quote}”</p>
              </article>
            ))}
          </div>
        ) : (
          <p>No supporting evidence found in this analysis.</p>
        )}
        <small>
          Verified quotations show text found in the resume; they do not prove professional ability.
        </small>
      </section>
    </>
  );
}
