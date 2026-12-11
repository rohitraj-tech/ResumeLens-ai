import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { documentRequest } from '@/features/documents/api';
import { SkillMatrix } from './SkillMatrix';
import { LearningOverview } from './LearningOverview';
import './skills.css';

export function SkillsPage() {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const analysisId = params.get('id') || '';
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const analyses = useQuery({
    queryKey: ['skill-analysis-list'],
    queryFn: () => documentRequest('/analyses?limit=50'),
    retry: false,
    staleTime: 30000
  });
  const skills = useQuery({
    queryKey: ['skill-intelligence', analysisId],
    queryFn: () => documentRequest(`/skill-intelligence/${analysisId}`),
    enabled: Boolean(analysisId),
    retry: false,
    staleTime: 30000
  });

  async function toggle(item, completed) {
    setBusy(item.normalizedSkill);
    setError('');
    const queryKey = ['skill-intelligence', analysisId];
    await client.cancelQueries({ queryKey });
    const previous = client.getQueryData(queryKey);
    client.setQueryData(
      queryKey,
      (current) =>
        current && {
          ...current,
          tasks: [
            ...current.tasks.filter((task) => task.skillKey !== item.normalizedSkill),
            { skillKey: item.normalizedSkill, label: item.skill, completed }
          ]
        }
    );
    try {
      await documentRequest('/learning-tasks', {
        method: 'PUT',
        body: { analysisId, skillKey: item.normalizedSkill, completed }
      });
      await client.invalidateQueries({ queryKey: ['skill-intelligence'] });
    } catch (err) {
      client.setQueryData(queryKey, previous);
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  const all = skills.data?.requirements || [];
  const requirements = all.filter(
    (item) =>
      item.skill.toLowerCase().includes(search.trim().toLowerCase()) &&
      (filter === 'all' || item.importance === filter || item.match === filter)
  );
  const categories = [
    ['required', 'Required'],
    ['preferred', 'Preferred'],
    ['uncertain-priority', 'Uncertain priority']
  ];
  return (
    <main className="overview page-width document-page skills-page">
      <div className="eyebrow">YOUR WORKSPACE / SKILL INTELLIGENCE</div>
      <h1>Skills, in context.</h1>
      <p>
        Explore requirements from a saved analysis and track your learning. Completed learning tasks
        do not become verified experience.
      </p>
      {analyses.isPending && <p role="status">Loading analyses…</p>}
      {analyses.isError && (
        <div role="alert">
          <p>Could not load analyses.</p>
          <button className="button secondary" onClick={() => analyses.refetch()}>
            Retry
          </button>
        </div>
      )}
      {analyses.data && (
        <section className="panel document-panel skills-workspace">
          <div className="skill-section-heading">
            <div>
              <span className="eyebrow">YOUR REQUIREMENTS / 01</span>
              <h2>Skill intelligence</h2>
            </div>
            {analysisId && (
              <Link className="text-link" to={`/app/analysis?id=${analysisId}`}>
                Open analysis →
              </Link>
            )}
          </div>
          <label className="auth-field skill-analysis-select">
            Analysis
            <select
              value={analysisId}
              disabled={Boolean(busy)}
              onChange={(event) => {
                setParams(event.target.value ? { id: event.target.value } : {});
                setError('');
              }}
            >
              <option value="">Select an analysis</option>
              {analysisId && !analyses.data.items.some((item) => item._id === analysisId) && (
                <option value={analysisId}>Selected analysis</option>
              )}
              {analyses.data.items.map((item) => (
                <option value={item._id} key={item._id}>
                  {item.jobTitle
                    ? `${item.jobTitle} · ${item.company || 'Company not recorded'} · `
                    : ''}
                  {item.provider === 'mock' ? 'Mock simulation' : item.model} ·{' '}
                  {new Date(item.createdAt).toLocaleString()}
                </option>
              ))}
            </select>
          </label>
          <p className="skill-helper">Showing up to 50 recent analyses.</p>
          {!analyses.data.items.length && !analysisId && (
            <div className="skill-empty">
              <strong>No analyses yet.</strong>
              <p>Start with a saved resume and job description.</p>
              <Link className="button primary" to="/app/analysis">
                Create an analysis
              </Link>
            </div>
          )}
          {analyses.data.items.length > 0 && !analysisId && (
            <div className="skill-empty">
              <strong>Choose an analysis to begin.</strong>
              <p>Your requirements and learning plan will appear here.</p>
            </div>
          )}
          {skills.isPending && analysisId && <p role="status">Loading skills…</p>}
          {skills.isError && (
            <div role="alert">
              <p>Could not load skills.</p>
              <button className="button secondary" onClick={() => skills.refetch()}>
                Retry
              </button>
            </div>
          )}
          {skills.data && (
            <>
              <p className="skill-provider">
                {skills.data.provider === 'mock'
                  ? 'Mock simulation — not live AI.'
                  : 'Review AI classifications and evidence before making decisions.'}
              </p>
              <div className="skill-category-grid">
                {categories.map(([key, label]) => {
                  const importance = key === 'uncertain-priority' ? 'uncertain' : key;
                  return (
                    <div key={key}>
                      <span className="eyebrow">{label.toUpperCase()}</span>
                      <strong>{all.filter((item) => item.importance === importance).length}</strong>
                      <small>Identified requirements</small>
                    </div>
                  );
                })}
              </div>
              <div className="skill-content">
                <section className="skill-matrix">
                  <div className="skill-section-heading">
                    <div>
                      <span className="eyebrow">REQUIREMENTS / 02</span>
                      <h2>Skills matrix</h2>
                    </div>
                    <span>{requirements.length} shown</span>
                  </div>
                  <div className="skills-controls">
                    <label className="auth-field">
                      Search skills
                      <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search requirements"
                      />
                    </label>
                    <label className="auth-field">
                      Filter
                      <select value={filter} onChange={(event) => setFilter(event.target.value)}>
                        <option value="all">All</option>
                        <option value="required">Required</option>
                        <option value="preferred">Preferred</option>
                        <option value="missing">Missing</option>
                        <option value="related">Related</option>
                        <option value="uncertain">Uncertain</option>
                        <option value="direct">Matched · direct</option>
                      </select>
                    </label>
                  </div>
                  <SkillMatrix
                    requirements={requirements}
                    tasks={skills.data.tasks}
                    analysisId={analysisId}
                    busy={busy}
                    onToggle={toggle}
                  />
                </section>
                <LearningOverview requirements={all} tasks={skills.data.tasks} />
              </div>
            </>
          )}
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
        </section>
      )}
    </main>
  );
}
