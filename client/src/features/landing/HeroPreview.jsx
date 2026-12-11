import { useState } from 'react';
import { Check, FileText, ShieldCheck, Sparkles } from 'lucide-react';

const tabs = ['Evidence', 'Suggestions'];
export function HeroPreview() {
  const [tab, setTab] = useState('Evidence');
  function onTabKey(event, index) {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    setTab(tabs[next]);
    document.getElementById(`hero-preview-tab-${next}`)?.focus();
  }
  return (
    <div
      id="demo-preview"
      className="hero-preview hero-reveal hero-reveal-preview"
      tabIndex={-1}
      aria-label="Fictional resume analysis preview"
    >
      <div className="hero-preview-top">
        <div className="hero-window-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <span>RESUMELENS / ANALYSIS</span>
        <span className="hero-preview-sample">FICTIONAL PREVIEW</span>
      </div>
      <div className="hero-preview-main">
        <div className="hero-document">
          <div className="hero-document-heading">
            <span className="hero-document-icon">
              <FileText size={16} aria-hidden="true" />
            </span>
            <div>
              <strong>Resume.pdf</strong>
              <small>Fictional example</small>
            </div>
            <span className="hero-document-page">01 / 01</span>
          </div>
          <div className="hero-document-content">
            <div className="hero-document-label">EXPERIENCE</div>
            <h3>Alex Morgan</h3>
            <p className="hero-document-role">Product Engineer</p>
            <div className="hero-document-line long" />
            <div className="hero-document-line medium" />
            <span className="hero-evidence">Built accessible product interfaces</span>
            <div className="hero-document-line long" />
            <div className="hero-document-line short" />
            <div className="hero-document-label hero-document-skills">SKILLS</div>
            <div className="hero-document-pills">
              <span>React</span>
              <span>Design systems</span>
            </div>
          </div>
        </div>
        <div className="hero-insights">
          <div className="hero-score-card">
            <span className="hero-card-label">EXAMPLE MATCH</span>
            <div className="hero-score">
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <circle className="hero-score-track" cx="50" cy="50" r="42" />
                <circle
                  className="hero-score-progress"
                  cx="50"
                  cy="50"
                  r="42"
                  pathLength="100"
                  strokeDasharray="82 18"
                />
              </svg>
              <div>
                <strong>
                  82<span>%</span>
                </strong>
                <small>sample score</small>
              </div>
            </div>
            <p>Illustrative only · not a prediction</p>
          </div>
          <div className="hero-skills-card">
            <span className="hero-card-label">SKILL COVERAGE / EXAMPLE</span>
            <div className="hero-skill-row">
              <span>Required skills</span>
              <strong>3 / 4</strong>
            </div>
            <div className="hero-skill-track">
              <span style={{ width: '75%' }} />
            </div>
            <div className="hero-skill-row">
              <span>Preferred skills</span>
              <strong>1 / 2</strong>
            </div>
            <div className="hero-skill-track">
              <span style={{ width: '50%' }} />
            </div>
          </div>
        </div>
      </div>
      <div className="hero-preview-bottom">
        <div className="hero-preview-tabs" role="tablist" aria-label="Example analysis view">
          {tabs.map((item, index) => (
            <button
              key={item}
              id={`hero-preview-tab-${index}`}
              role="tab"
              type="button"
              aria-selected={tab === item}
              aria-controls="hero-preview-panel"
              tabIndex={tab === item ? 0 : -1}
              onClick={() => setTab(item)}
              onKeyDown={(event) => onTabKey(event, index)}
            >
              {item}
            </button>
          ))}
        </div>
        <div
          id="hero-preview-panel"
          role="tabpanel"
          aria-labelledby={`hero-preview-tab-${tabs.indexOf(tab)}`}
          className="hero-preview-detail"
        >
          {tab === 'Evidence' ? (
            <>
              <span className="hero-detail-icon">
                <Check size={16} aria-hidden="true" />
              </span>
              <div>
                <strong>Evidence connected</strong>
                <p>“Built accessible product interfaces”</p>
                <small>Example evidence from a fictional resume</small>
              </div>
            </>
          ) : (
            <>
              <span className="hero-detail-icon">
                <Sparkles size={16} aria-hidden="true" />
              </span>
              <div>
                <strong>Add useful context</strong>
                <p>Describe your specific contribution if it reflects your real experience.</p>
                <small>Illustrative suggestion · not an AI result</small>
              </div>
            </>
          )}
        </div>
        <div className="hero-validation">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>Example validation status · not live AI</span>
        </div>
      </div>
    </div>
  );
}
