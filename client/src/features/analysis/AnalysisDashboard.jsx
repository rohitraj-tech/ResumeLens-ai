import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EvidenceExplorer, isVerifiedEvidence } from './EvidenceExplorer';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { sortRecommendations } from './recommendations';
import { DashboardSummary } from './DashboardSummary';
import { ScoreSummary } from './ScoreSummary';
import { SkillsPanel } from './SkillsPanel';
import './analysis-results.css';

const labels = {
  required: 'Required skills',
  experience: 'Experience evidence',
  preferred: 'Preferred skills',
  clarity: 'Resume structure',
  terminology: 'Role terminology'
};
const tabs = ['Overview', 'Skills', 'Evidence', 'Improvements', 'AI Execution'];

function Breakdown({ scoring }) {
  if (!scoring)
    return <p>This analysis predates scoring. Run a new analysis to calculate a score.</p>;
  const data = Object.entries(scoring.components)
    .filter(([, item]) => item.value !== null)
    .map(([key, item]) => ({ name: labels[key], value: item.value }));
  return (
    <>
      <div
        className="score-chart"
        role="img"
        aria-label="Score breakdown; values are also listed below"
      >
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data} layout="vertical" margin={{ left: 12, right: 18 }}>
            <CartesianGrid stroke="var(--border)" horizontal={false} />
            <XAxis type="number" domain={[0, 100]} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
            <YAxis
              dataKey="name"
              type="category"
              width={135}
              tick={{ fill: 'var(--muted)', fontSize: 10 }}
            />
            <Tooltip
              contentStyle={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text)'
              }}
            />
            <Bar
              dataKey="value"
              fill="var(--primary)"
              radius={[0, 4, 4, 0]}
              name="Component score"
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="breakdown-list">
        {Object.entries(scoring.components).map(([key, item]) => (
          <div key={key}>
            <span>{labels[key]}</span>
            <strong>{item.value === null ? 'Not available' : `${item.value}/100`}</strong>
            <small>
              Weight: {Math.round(item.weight * 100)}%
              {item.value === null
                ? ' · excluded'
                : ` · effective ${item.effectiveWeight}% · contribution ≈ ${((item.value * item.effectiveWeight) / 100).toFixed(2)} points`}
            </small>
          </div>
        ))}
      </div>
      <p className="result-formula">
        Estimated score = sum of each available component score × its effective weight. Weights are
        renormalized when a component is unavailable; displayed values and contributions are
        rounded.
      </p>
    </>
  );
}

export function AnalysisDashboard({ analysis, execution }) {
  const [tab, setTab] = useState('Overview');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const result = analysis.result;
  const scoring = analysis.scoring;
  function tabKey(event, index) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    setTab(tabs[next]);
    document.getElementById(`analysis-tab-${next}`)?.focus();
  }
  return (
    <section className="panel document-panel analysis-result">
      <div className="section-label">
        {analysis.provider === 'mock'
          ? 'MOCK SIMULATION · NOT LIVE AI'
          : `GEMINI · ${analysis.model}`}{' '}
        <span>{analysis.promptVersion}</span>
      </div>
      <h2>Evidence and requirements</h2>
      <p>
        Estimated job-match score — not an official ATS score or a hiring probability.{' '}
        {result.evidenceNotice}
      </p>
      <details className="result-limitations">
        <summary>Analysis limitations</summary>
        <p>
          Matches are interpretations of the supplied text and may miss context or be uncertain. A
          verified quotation confirms text presence, not professional ability or factual accuracy.
          Review recommendations against your actual experience.
        </p>
      </details>
      <div className="analysis-tabs" role="tablist" aria-label="Analysis views">
        {tabs.map((name, index) => (
          <button
            key={name}
            role="tab"
            id={`analysis-tab-${index}`}
            aria-selected={tab === name}
            aria-controls="analysis-tabpanel"
            tabIndex={tab === name ? 0 : -1}
            onClick={() => setTab(name)}
            onKeyDown={(event) => tabKey(event, index)}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        id="analysis-tabpanel"
        role="tabpanel"
        aria-labelledby={`analysis-tab-${tabs.indexOf(tab)}`}
      >
        {tab === 'Overview' && (
          <>
            <ScoreSummary scoring={scoring} />
            {scoring && scoring.total == null && (
              <div className="analysis-item" role="status">
                <h3>How to get a score</h3>
                <p>
                  Check that the saved job description includes the actual required or preferred
                  skills, then run a new analysis. Only include requirements from the real job
                  posting.
                </p>
                {analysis.provider === 'mock' && (
                  <p>
                    This mock simulation recognizes a limited list of technical skills and is not
                    live AI. It can miss other fields and cannot provide personalized AI rewrites.
                  </p>
                )}
                <Link className="text-link" to="/app/jobs">
                  Edit job description →
                </Link>
              </div>
            )}
            <DashboardSummary
              result={result}
              onEvidence={(index) => {
                setSelectedIndex(index);
                setTab('Evidence');
              }}
              onImprovements={() => setTab('Improvements')}
            />
            {scoring?.keywordStuffing && (
              <p className="document-warning">Repeated terms triggered the structure safeguard.</p>
            )}
            <h3>Score breakdown</h3>
            <Breakdown scoring={scoring} />
            {result.warnings.map((warning) => (
              <p className="document-warning" key={warning}>
                {warning}
              </p>
            ))}
          </>
        )}
        {tab === 'Skills' && (
          <SkillsPanel
            result={result}
            source={analysis.resumeSnapshot}
            onSelect={(index) => {
              setSelectedIndex(index);
              setTab('Evidence');
            }}
          />
        )}
        {tab === 'Evidence' && (
          <EvidenceExplorer
            analysis={analysis}
            selectedIndex={selectedIndex}
            setSelectedIndex={setSelectedIndex}
          />
        )}
        {tab === 'Improvements' && (
          <>
            <h3>Priority recommendations</h3>
            {analysis.provider === 'mock' && (
              <p>
                Mock mode does not generate personalized AI rewrites. In the Improvement Studio you
                can edit your resume and try a clearly labeled formatting suggestion.
              </p>
            )}
            {result.recommendations.length ? (
              sortRecommendations(result.recommendations).map((item, index) => (
                <article className="analysis-item" key={index}>
                  <span className="status-pill">{item.priority} priority</span>
                  <p>{item.text}</p>
                </article>
              ))
            ) : (
              <p>No recommendations were generated.</p>
            )}
            <Link className="text-link" to="/app/studio">
              Open Improvement Studio →
            </Link>
            <h3>Claims to review</h3>
            <p>These are suggestions for human review, not findings of dishonesty.</p>
            {result.unsupportedClaims.length ? (
              result.unsupportedClaims.map((item, index) => (
                <p key={index}>
                  “{item.claim}” — {item.reason}
                </p>
              ))
            ) : (
              <p>No claims flagged for review.</p>
            )}
            <h3>Relevant experience and projects</h3>
            {result.experience.length ? (
              result.experience.map((item, index) => (
                <p key={index}>
                  {isVerifiedEvidence(item.evidence, analysis.resumeSnapshot)
                    ? `“${item.evidence.quote}”`
                    : 'Quotation unavailable or not verifiable.'}{' '}
                  — {item.relevance}
                </p>
              ))
            ) : (
              <p>No relevant experience quotations were identified.</p>
            )}
          </>
        )}
        {tab === 'AI Execution' && (
          <>
            <h3>Execution details</h3>
            {execution ? (
              <dl className="execution-details">
                <dt>Provider</dt>
                <dd>{execution.provider === 'mock' ? 'Mock simulation' : execution.provider}</dd>
                <dt>Model</dt>
                <dd>{execution.model}</dd>
                <dt>Status</dt>
                <dd>{execution.status}</dd>
                <dt>Prompt version</dt>
                <dd>{execution.promptVersion}</dd>
                <dt>Duration</dt>
                <dd>
                  {Number.isFinite(execution.durationMs)
                    ? `${execution.durationMs} ms`
                    : 'Not available'}
                </dd>
                <dt>Reported tokens</dt>
                <dd>
                  {(execution.usage?.providerCalls || execution.usage?.attempts)?.some(
                    (x) => (x?.usage?.totalTokens ?? x?.totalTokens) != null
                  )
                    ? (execution.usage.providerCalls || execution.usage.attempts).reduce(
                        (sum, x) => sum + (x?.usage?.totalTokens ?? x?.totalTokens ?? 0),
                        0
                      )
                    : 'Not reported'}
                </dd>
              </dl>
            ) : (
              <p>Execution metadata is not available for this analysis.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
