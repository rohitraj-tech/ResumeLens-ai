import { learningNeeded } from './SkillMatrix';

export function LearningOverview({ requirements, tasks }) {
  const ordered = [...requirements]
    .filter(learningNeeded)
    .sort((a, b) => Number(b.importance === 'required') - Number(a.importance === 'required'));
  const unique = new Map();
  for (const item of ordered)
    if (!unique.has(item.normalizedSkill)) unique.set(item.normalizedSkill, item);
  const items = [...unique.values()];
  const completed = items.filter((item) =>
    tasks.some((task) => task.skillKey === item.normalizedSkill && task.completed)
  ).length;
  return (
    <section className="skill-learning">
      <div className="skill-section-heading">
        <div>
          <span className="eyebrow">LEARNING PLAN / SELF-REPORTED</span>
          <h2>What to work on</h2>
        </div>
        <span>
          {completed} / {items.length} completed
        </span>
      </div>
      {items.length ? (
        <>
          <p>
            Prioritized from the selected analysis. Progress follows the skill across your analyses.
          </p>
          <ol>
            {items.slice(0, 4).map((item) => (
              <li key={item.normalizedSkill}>
                <span className="skill-priority-label">
                  {item.importance === 'required' ? 'HIGH PRIORITY' : 'REVIEW PRIORITY'}
                </span>
                <strong>{item.skill}</strong>
                <span>
                  {item.match} ·{' '}
                  {tasks.some((task) => task.skillKey === item.normalizedSkill && task.completed)
                    ? 'Completed'
                    : 'Not completed'}
                </span>
              </li>
            ))}
          </ol>
          <p>
            Use the checklist in the matrix to update progress. Checking an item records study
            progress only; it does not prove professional ability.
          </p>
        </>
      ) : (
        <p>No learning tasks are suggested for this analysis.</p>
      )}
    </section>
  );
}
