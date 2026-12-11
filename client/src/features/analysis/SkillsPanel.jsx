import { useMemo, useState } from 'react';
import { isVerifiedEvidence } from './EvidenceExplorer';

export function SkillsPanel({ result, source, onSelect }) {
  const [search, setSearch] = useState('');
  const [importance, setImportance] = useState('all');
  const [match, setMatch] = useState('all');
  const [sort, setSort] = useState('original');
  const requirements = useMemo(() => {
    const filtered = (result.requirements || [])
      .map((item, index) => ({ item, index }))
      .filter(
        ({ item }) =>
          item.skill.toLowerCase().includes(search.trim().toLowerCase()) &&
          (importance === 'all' || item.importance === importance) &&
          (match === 'all' || item.match === match)
      );
    if (sort === 'alphabetical') filtered.sort((a, b) => a.item.skill.localeCompare(b.item.skill));
    if (sort === 'priority') {
      const rank = { required: 0, preferred: 1, uncertain: 2 };
      filtered.sort(
        (a, b) =>
          (rank[a.item.importance] ?? 3) - (rank[b.item.importance] ?? 3) || a.index - b.index
      );
    }
    return filtered;
  }, [result.requirements, search, importance, match, sort]);
  return (
    <div className="result-skills">
      <div className="result-panel-heading">
        <div>
          <span className="eyebrow">REQUIREMENTS / JOB DESCRIPTION</span>
          <h3>Skills in context</h3>
        </div>
        <span>{requirements.length} shown</span>
      </div>
      <div className="result-filters">
        <label className="auth-field">
          Search skills
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search requirements"
          />
        </label>
        <label className="auth-field">
          Requirement
          <select value={importance} onChange={(event) => setImportance(event.target.value)}>
            <option value="all">All requirements</option>
            <option value="required">Required</option>
            <option value="preferred">Preferred</option>
            <option value="uncertain">Uncertain priority</option>
          </select>
        </label>
        <label className="auth-field">
          Match status
          <select value={match} onChange={(event) => setMatch(event.target.value)}>
            <option value="all">All matches</option>
            <option value="direct">Direct</option>
            <option value="related">Related</option>
            <option value="missing">Missing</option>
            <option value="uncertain">Uncertain</option>
          </select>
        </label>
        <label className="auth-field">
          Sort by
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="original">Analysis order</option>
            <option value="priority">Requirement priority</option>
            <option value="alphabetical">Skill name</option>
          </select>
        </label>
      </div>
      {requirements.length ? (
        requirements.map(({ item, index }) => (
          <button
            className="library-item result-skill-row"
            key={`${item.skill}-${index}`}
            onClick={() => onSelect(index)}
          >
            <strong>{item.skill}</strong>
            <span>
              {item.importance} · <span className={`match-${item.match}`}>{item.match}</span> →
            </span>
          </button>
        ))
      ) : (
        <p>
          {result.requirements?.length
            ? 'No requirements match these filters.'
            : 'No verifiable requirements were identified.'}
        </p>
      )}
      <h3>Resume skills</h3>
      {result.resumeSkills?.length ? (
        result.resumeSkills.map((item, index) => (
          <p key={`${item.skill}-${index}`}>
            {item.skill} —{' '}
            {isVerifiedEvidence(item.evidence, source)
              ? `“${item.evidence.quote}”`
              : 'Quotation unavailable or not verifiable.'}
          </p>
        ))
      ) : (
        <p>No verifiable skills were identified.</p>
      )}
    </div>
  );
}
