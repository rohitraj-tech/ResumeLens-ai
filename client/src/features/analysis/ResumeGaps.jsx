import { Link } from 'react-router-dom';
import './resume-gaps.css';

const priority = { required: 0, preferred: 1, uncertain: 2 };
const descriptions = {
  missing:
    'No supporting resume text was identified. If you have this skill, mention it and a relevant project or experience; otherwise use it as a learning goal.',
  uncertain:
    'The match needs review. If you have relevant experience, explain it more clearly in your resume.',
  related:
    'Related evidence was found; check whether your project or experience clearly addresses this requirement.'
};

export function ResumeGaps({ requirements = [], onSelect, analysisLink, limit }) {
  const gaps = requirements
    .map((item, index) => ({ ...item, index }))
    .filter((item) => Object.hasOwn(descriptions, item.match))
    .sort((a, b) => (priority[a.importance] ?? 2) - (priority[b.importance] ?? 2));
  const displayed = limit ? gaps.slice(0, limit) : gaps;

  return (
    <section
      className="resume-gaps"
      aria-labelledby={onSelect ? 'analysis-gaps-title' : 'overview-gaps-title'}
    >
      <h3 id={onSelect ? 'analysis-gaps-title' : 'overview-gaps-title'}>What to add or review</h3>
      {!requirements.length ? (
        <p>
          No job requirements were identified. Check the job description and run a new analysis.
        </p>
      ) : !gaps.length ? (
        <p>No missing, uncertain or related requirements were identified in this analysis.</p>
      ) : (
        <>
          <p>Prioritized from the saved job requirements and analysis.</p>
          <ul className="resume-gap-list">
            {displayed.map((item) => (
              <li key={`${item.skill}-${item.index}`}>
                <div>
                  <strong>{item.skill}</strong>{' '}
                  <span className="resume-gap-label">
                    {item.importance} · {item.match}
                  </span>
                </div>
                <p>{descriptions[item.match]}</p>
                {onSelect ? (
                  <button className="resume-gap-link" onClick={() => onSelect(item.index)}>
                    Review evidence for {item.skill} →
                  </button>
                ) : (
                  <Link className="resume-gap-link" to={analysisLink}>
                    Review analysis →
                  </Link>
                )}
              </li>
            ))}
          </ul>
          {limit && gaps.length > limit && (
            <Link className="text-link" to={analysisLink}>
              View all {gaps.length} items →
            </Link>
          )}
        </>
      )}
      <p className="resume-gap-note">
        Add skills, projects or details only when they reflect your real experience. Missing
        evidence does not prove you lack a skill.
      </p>
    </section>
  );
}
