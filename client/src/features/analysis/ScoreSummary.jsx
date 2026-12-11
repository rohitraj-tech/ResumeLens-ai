export function ScoreSummary({ scoring }) {
  const value = scoring?.total;
  const valid = Number.isFinite(value) && value >= 0 && value <= 100;
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="result-score-overview">
      <div
        className="result-score-ring"
        role="img"
        aria-label={
          valid
            ? `Estimated job-match score: ${value} percent`
            : 'Estimated job-match score unavailable'
        }
      >
        <svg viewBox="0 0 112 112" aria-hidden="true">
          <circle className="score-track" cx="56" cy="56" r={radius} />
          <circle
            className="score-progress"
            cx="56"
            cy="56"
            r={radius}
            strokeDasharray={circumference}
            strokeDashoffset={valid ? circumference * (1 - value / 100) : circumference}
          />
        </svg>
        <strong>{valid ? `${value}%` : '—'}</strong>
      </div>
      <div className="result-score-copy">
        <span className="eyebrow">ESTIMATED JOB MATCH</span>
        <h3>{valid ? 'A clearer view of your fit.' : 'Score unavailable'}</h3>
        <p>
          {valid
            ? `Calculated with scoring version ${scoring.version}.`
            : scoring?.unavailableReason || 'This analysis predates scoring.'}
        </p>
        <small>This is an estimate, not an official ATS score or hiring probability.</small>
      </div>
      <div className="result-coverage">
        <span className="eyebrow">SKILL COVERAGE</span>
        <p>
          Required:{' '}
          <strong>
            {scoring?.components?.required?.value == null
              ? 'Not available'
              : `${scoring.components.required.value}%`}
          </strong>
        </p>
        <p>
          Preferred:{' '}
          <strong>
            {scoring?.components?.preferred?.value == null
              ? 'Not available'
              : `${scoring.components.preferred.value}%`}
          </strong>
        </p>
      </div>
    </div>
  );
}
