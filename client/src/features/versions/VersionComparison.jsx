import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { diffWordsWithSpace } from 'diff';
import { documentRequest } from '@/features/documents/api';

function AnalysisChoice({ label, items, value, onChange }) {
  return (
    <label className="auth-field">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {items.map((item) => (
          <option key={item._id} value={item._id}>
            {item.provider === 'mock' ? 'Mock simulation' : item.provider} ·{' '}
            {new Date(item.createdAt).toLocaleString()} · job {String(item.jobId).slice(-6)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Coverage({ title, first, second }) {
  const value = (analysis, key) => analysis?.scoring?.components?.[key]?.value;
  const show = (number) => (number == null ? 'Not available' : `${number}%`);
  return (
    <div className="version-coverage">
      <span>{title}</span>
      <strong>
        {show(value(first, title.toLowerCase()))} → {show(value(second, title.toLowerCase()))}
      </strong>
    </div>
  );
}

export function VersionComparison({ selected, comparison }) {
  const [firstId, setFirstId] = useState(comparison.analyses[0]?._id || '');
  const [secondId, setSecondId] = useState(selected.analyses[0]?._id || '');
  const first = comparison.analyses.find((item) => item._id === firstId);
  const second = selected.analyses.find((item) => item._id === secondId);
  const scores = useQuery({
    queryKey: ['score-comparison', firstId, secondId],
    queryFn: () => documentRequest(`/analysis-comparisons?first=${firstId}&second=${secondId}`),
    enabled: Boolean(first && second),
    retry: false,
    staleTime: 30000
  });
  return (
    <section className="version-compare">
      <div className="version-section-heading">
        <div>
          <span className="eyebrow">COMPARISON / TWO SNAPSHOTS</span>
          <h2>Text comparison</h2>
        </div>
        <span>Comparison → selected</span>
      </div>
      <p>
        <del>Removed</del> · <ins>Added</ins>
      </p>
      <div className="version-diff">
        {diffWordsWithSpace(comparison.version.text, selected.version.text).map((part, index) =>
          part.added ? (
            <ins key={index}>{part.value}</ins>
          ) : part.removed ? (
            <del key={index}>{part.value}</del>
          ) : (
            <span key={index}>{part.value}</span>
          )
        )}
      </div>
      <div className="version-score">
        <span className="eyebrow">EVIDENCE / SAME JOB AND SCORING</span>
        <h3>Score comparison</h3>
        <p>
          Analyses are associated with identical saved resume content; up to 50 recent analyses are
          shown per version.
        </p>
        {!first || !second ? (
          <p>Both versions need an associated analysis before scores can be compared.</p>
        ) : (
          <>
            <div className="version-analysis-selects">
              <AnalysisChoice
                label="Comparison version analysis"
                items={comparison.analyses}
                value={firstId}
                onChange={setFirstId}
              />
              <AnalysisChoice
                label="Selected version analysis"
                items={selected.analyses}
                value={secondId}
                onChange={setSecondId}
              />
            </div>
            {scores.isPending ? (
              <p role="status">Checking score compatibility…</p>
            ) : scores.isError ? (
              <div role="alert">
                <p>Could not check score compatibility.</p>
                <button className="button secondary" onClick={() => scores.refetch()}>
                  Retry comparison
                </button>
              </div>
            ) : scores.data?.compatible ? (
              <>
                <div className="version-score-values">
                  <span>Estimated job-match score</span>
                  <strong>
                    {scores.data.first}% → {scores.data.second}%
                  </strong>
                  <small>
                    Change: {scores.data.difference >= 0 ? '+' : ''}
                    {scores.data.difference} points
                  </small>
                </div>
                <h3>Skill coverage comparison</h3>
                <Coverage title="Required" first={first} second={second} />
                <Coverage title="Preferred" first={first} second={second} />
                <p>
                  Percentages come from the selected compatible analyses; not an official ATS score
                  or hiring probability.
                </p>
              </>
            ) : (
              <p className="version-incompatible">
                {scores.data?.reason || 'These analyses cannot be compared.'}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
