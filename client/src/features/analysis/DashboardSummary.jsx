import { Link } from 'react-router-dom';
import { sortRecommendations } from './recommendations';
import { ResumeGaps } from './ResumeGaps';

const categories = [
  { key: 'direct', label: 'Direct', color: 'var(--career-direct)' },
  { key: 'related', label: 'Related', color: 'var(--primary)' },
  { key: 'missing', label: 'Missing', color: 'var(--muted)' },
  { key: 'uncertain', label: 'Uncertain', color: 'var(--warning)' }
];

export function DashboardSummary({ result, onEvidence, onImprovements }) {
  const requirements = result.requirements || [];
  const counts = Object.fromEntries(
    categories.map(({ key }) => [key, requirements.filter((item) => item.match === key).length])
  );
  const recommendations = sortRecommendations(result.recommendations || []);
  return (
    <div className="career-summary">
      <div className="career-card">
        <div className="career-card-heading">
          <div>
            <span className="eyebrow">REQUIREMENT COVERAGE</span>
            <h3>Where you stand</h3>
          </div>
          <strong>{requirements.length} identified</strong>
        </div>
        {requirements.length > 0 ? (
          <>
            <div
              className="career-distribution"
              role="img"
              aria-label={categories.map(({ key, label }) => `${label}: ${counts[key]}`).join(', ')}
            >
              {categories.map(
                ({ key, color }) =>
                  counts[key] > 0 && (
                    <span
                      key={key}
                      style={{
                        width: `${(counts[key] / requirements.length) * 100}%`,
                        background: color
                      }}
                    />
                  )
              )}
            </div>
            <div className="career-legend">
              {categories.map(({ key, label, color }) => (
                <span key={key}>
                  <i style={{ background: color }} aria-hidden="true" />
                  {label} <strong>{counts[key]}</strong>
                </span>
              ))}
            </div>
          </>
        ) : (
          <p>No requirements were identified for this analysis.</p>
        )}
        <p className="career-muted">
          A quotation confirms text appears in the resume; it does not verify ability.
        </p>
      </div>
      <div className="career-card">
        <div className="career-card-heading">
          <div>
            <span className="eyebrow">YOUR NEXT STEPS</span>
            <h3>What to improve</h3>
          </div>
        </div>
        {recommendations.length ? (
          <ol className="career-recommendations">
            {recommendations.slice(0, 3).map((item, index) => (
              <li key={index}>
                <span className="status-pill">{item.priority} priority</span>
                <p>{item.text}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p>No recommendations were generated for this analysis.</p>
        )}
        {recommendations.length > 3 && (
          <button className="button secondary" onClick={onImprovements}>
            See all recommendations
          </button>
        )}
        <Link className="text-link" to="/app/studio">
          Improve your resume in the Studio →
        </Link>
      </div>
      <div className="career-card career-card-wide">
        <span className="eyebrow">RESUME CHECKLIST</span>
        <ResumeGaps requirements={requirements} onSelect={onEvidence} />
      </div>
    </div>
  );
}
