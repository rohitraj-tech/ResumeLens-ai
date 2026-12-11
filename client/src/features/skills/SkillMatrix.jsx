import { SkillEvidence } from './SkillEvidence';

export const learningNeeded = (item) => ['missing', 'related', 'uncertain'].includes(item.match);

export function SkillMatrix({ requirements, tasks, analysisId, busy, onToggle }) {
  if (!requirements.length) return <p>No skills match these filters.</p>;
  return (
    <div className="table-wrap skill-table">
      <table>
        <thead>
          <tr>
            <th>Skill</th>
            <th>Requirement</th>
            <th>Match</th>
            <th>Evidence and learning</th>
          </tr>
        </thead>
        <tbody>
          {requirements.map((item, index) => {
            const task = tasks.find((entry) => entry.skillKey === item.normalizedSkill);
            return (
              <tr role="row" key={`${item.normalizedSkill}-${index}`}>
                <td role="cell" data-label="Skill">
                  <strong>{item.skill}</strong>
                </td>
                <td role="cell" data-label="Requirement">
                  <span className="skill-category">{item.importance}</span>
                </td>
                <td role="cell" data-label="Match">
                  <span className={`skill-match skill-match-${item.match}`}>{item.match}</span>
                </td>
                <td role="cell" data-label="Evidence and learning">
                  <SkillEvidence item={item} analysisId={analysisId} />
                  {learningNeeded(item) && (
                    <>
                      <p className="skill-priority">
                        {item.importance === 'required' ? 'High priority' : 'Review priority'}:
                        study and practice before claiming this skill.
                      </p>
                      <label className="skill-check">
                        <input
                          type="checkbox"
                          checked={Boolean(task?.completed)}
                          disabled={Boolean(busy)}
                          onChange={(event) => onToggle(item, event.target.checked)}
                        />{' '}
                        Learning task completed
                      </label>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
