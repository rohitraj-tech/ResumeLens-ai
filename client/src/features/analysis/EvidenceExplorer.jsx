import { useEffect, useMemo, useState } from 'react';

export function isVerifiedEvidence(evidence, source) {
  return Boolean(
    evidence &&
    typeof source === 'string' &&
    typeof evidence.quote === 'string' &&
    Number.isInteger(evidence.start) &&
    Number.isInteger(evidence.end) &&
    evidence.start >= 0 &&
    evidence.end > evidence.start &&
    evidence.end <= source.length &&
    source.slice(evidence.start, evidence.end) === evidence.quote
  );
}

export function EvidenceExplorer({ analysis, selectedIndex, setSelectedIndex }) {
  const requirements = analysis.result.requirements || [];
  const selected = requirements[selectedIndex];
  const source = analysis.resumeSnapshot;
  const verified = isVerifiedEvidence(selected?.evidence, source);
  const jobVerified = isVerifiedEvidence(selected?.jobEvidence, analysis.jobSnapshot);
  const [search, setSearch] = useState('');
  const sections = useMemo(() => {
    if (!source) return [];
    return [
      ...source.matchAll(
        /^(summary|profile|objective|experience|work experience|employment|education|skills|technical skills|projects|certifications|awards|volunteer experience)\s*:?\s*$/gim
      )
    ].map((match) => ({ label: match[1], start: match.index }));
  }, [source]);
  const fragments = useMemo(() => {
    if (!source) return [];
    const evidence = requirements
      .map((item, index) => ({ ...item.evidence, index }))
      .filter((item) => isVerifiedEvidence(item, source));
    const searches = [];
    if (search.trim()) {
      let start = 0;
      const needle = search.toLowerCase();
      const haystack = source.toLowerCase();
      while ((start = haystack.indexOf(needle, start)) !== -1 && searches.length < 100) {
        searches.push({ start, end: start + needle.length });
        start += Math.max(needle.length, 1);
      }
    }
    const bounds = [
      ...new Set([
        0,
        source.length,
        ...sections.map((x) => x.start),
        ...evidence.flatMap((x) => [x.start, x.end]),
        ...searches.flatMap((x) => [x.start, x.end])
      ])
    ].sort((a, b) => a - b);
    return bounds.slice(0, -1).map((start, i) => {
      const end = bounds[i + 1];
      return {
        start,
        text: source.slice(start, end),
        selected: evidence.some(
          (x) => x.index === selectedIndex && start >= x.start && end <= x.end
        ),
        evidence: evidence.some((x) => start >= x.start && end <= x.end),
        search: searches.some((x) => start >= x.start && end <= x.end)
      };
    });
  }, [source, requirements, selectedIndex, search, sections]);
  useEffect(() => {
    if (verified)
      document.getElementById(`evidence-${selectedIndex}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedIndex, verified]);
  return (
    <div className="explorer">
      <section className="explorer-source">
        <div className="explorer-heading">
          <h3>Resume text</h3>
          <span>Contact-masked snapshot</span>
        </div>
        {source ? (
          <>
            <label className="auth-field">
              Search resume
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search text"
              />
            </label>
            <nav className="section-nav" aria-label="Resume sections">
              {sections.map((section) => (
                <button
                  key={section.start}
                  onClick={() =>
                    document
                      .getElementById(`resume-section-${section.start}`)
                      ?.scrollIntoView?.({ block: 'nearest' })
                  }
                >
                  {section.label}
                </button>
              ))}
            </nav>
            <div
              className="resume-source"
              tabIndex={0}
              aria-label="Resume text with verified evidence highlighted"
            >
              {fragments.map((fragment) => (
                <span
                  key={fragment.start}
                  id={
                    sections.some((section) => section.start === fragment.start)
                      ? `resume-section-${fragment.start}`
                      : undefined
                  }
                  className={
                    fragment.selected
                      ? 'evidence-selected'
                      : fragment.search
                        ? 'search-highlight'
                        : fragment.evidence
                          ? 'evidence-highlight'
                          : undefined
                  }
                >
                  {requirements.map((item, index) =>
                    isVerifiedEvidence(item.evidence, source) &&
                    item.evidence.start === fragment.start ? (
                      <span id={`evidence-${index}`} key={index} />
                    ) : null
                  )}
                  {fragment.text}
                </span>
              ))}
            </div>
          </>
        ) : (
          <p>
            This older analysis has no saved resume snapshot. Run a new analysis to explore
            evidence.
          </p>
        )}
      </section>
      <section className="explorer-detail">
        <h3>Evidence Explorer</h3>
        <p>Choose a requirement to inspect the verified quotation.</p>
        <div className="skill-buttons">
          {requirements.map((item, index) => (
            <button
              key={`${item.skill}-${index}`}
              className={index === selectedIndex ? 'selected' : ''}
              aria-pressed={index === selectedIndex}
              onClick={() => {
                setSelectedIndex(index);
                if (isVerifiedEvidence(item.evidence, source))
                  document
                    .getElementById(`evidence-${index}`)
                    ?.scrollIntoView?.({ block: 'nearest' });
              }}
            >
              {item.skill}
            </button>
          ))}
        </div>
        {selected ? (
          <article className="evidence-detail">
            <div className="section-label">
              <span className={`result-match match-${selected.match}`}>{selected.match}</span>{' '}
              <span>{selected.importance} requirement</span>
            </div>
            <h4>{selected.skill}</h4>
            <strong>Job requirement</strong>
            {jobVerified ? (
              <p>“{selected.jobEvidence.quote}”</p>
            ) : (
              <p>Job quotation unavailable or not verifiable against the saved snapshot.</p>
            )}
            <strong>Supporting quotation</strong>
            {verified ? (
              <blockquote>
                “{selected.evidence.quote}”{' '}
                <small>
                  · characters {selected.evidence.start}–{selected.evidence.end}
                </small>
              </blockquote>
            ) : selected.evidence ? (
              <p>This quotation cannot be reverified against the saved snapshot.</p>
            ) : (
              <p>No supporting evidence found.</p>
            )}
            <strong>Explanation</strong>
            <p>
              {selected.evidence && !verified
                ? 'The quotation could not be verified against this analysis snapshot.'
                : selected.match === 'direct'
                  ? 'The identified skill appears in the verified resume quotation.'
                  : selected.match === 'related'
                    ? 'The provider identified a potentially related quotation; this interpretation needs review.'
                    : selected.match === 'missing'
                      ? 'The provider did not identify supporting evidence. This does not prove the skill is absent.'
                      : 'The relationship could not be established confidently.'}
            </p>
            <strong>Recommendation</strong>
            <p>
              Review the job requirement and add relevant detail only if supported by your real
              experience.
            </p>
            <strong>Uncertainty</strong>
            <p>
              A verified quotation confirms text presence, not professional ability or factual
              accuracy.
            </p>
          </article>
        ) : (
          <p>No requirements are available for this analysis.</p>
        )}
      </section>
    </div>
  );
}
