import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin, BriefcaseBusiness, ExternalLink } from 'lucide-react';
import { documentRequest } from '@/features/documents/api';

export function OpportunitiesPage() {
  const [interest, setInterest] = useState('');
  const [resumeId, setResumeId] = useState('');
  const [source, setSource] = useState('india');
  const [city, setCity] = useState('');
  const [type, setType] = useState('');
  const [search, setSearch] = useState({
    source: 'india',
    interest: '',
    city: '',
    type: '',
    page: '1'
  });
  const resumes = useQuery({
    queryKey: ['career-resumes'],
    queryFn: () => documentRequest('/resumes?limit=50')
  });
  const results = useQuery({
    queryKey: ['opportunities', search],
    queryFn: ({ signal }) => {
      const { source: selectedSource, ...query } = search;
      return documentRequest(
        `/opportunities${selectedSource === 'india' ? '/india' : ''}?${new URLSearchParams(query)}`,
        { signal }
      );
    },
    enabled: Boolean(search),
    retry: false,
    staleTime: 60_000
  });
  function submit(event) {
    event.preventDefault();
    setSearch({
      source,
      interest: interest.trim(),
      ...(resumeId ? { resumeId } : {}),
      ...(source === 'india' ? { city: city.trim(), type, page: '1' } : { location: 'remote' })
    });
  }
  function page(direction) {
    setSearch((current) => ({ ...current, page: String(Number(current.page) + direction) }));
  }
  const indiaLink = `https://www.linkedin.com/jobs/search/?${new URLSearchParams({ keywords: search?.interest || interest, location: 'India' })}`;
  return (
    <main className="overview page-width document-page">
      <div className="eyebrow">YOUR WORKSPACE / JOB OPPORTUNITIES</div>
      <h1>Find work that fits.</h1>
      <p>
        Explore real openings by role, location and job type. Choose a saved resume to highlight
        matching skill words.
      </p>
      <section className="panel document-panel job-search-panel">
        <form onSubmit={submit}>
          <div className="job-search-grid">
            <label className="auth-field">
              Role or field of interest
              <input
                value={interest}
                minLength={source === 'remote' ? 2 : undefined}
                maxLength={100}
                required={source === 'remote'}
                placeholder="e.g. React developer"
                onChange={(event) => setInterest(event.target.value)}
              />
            </label>
            <label className="auth-field">
              Job source
              <select value={source} onChange={(event) => setSource(event.target.value)}>
                <option value="india">India jobs · Youth4work</option>
                <option value="remote">Remote jobs · Arbeitnow</option>
              </select>
            </label>
            {source === 'india' && (
              <>
                <label className="auth-field">
                  City (optional)
                  <input
                    value={city}
                    maxLength={100}
                    placeholder="e.g. Bangalore"
                    onChange={(event) => setCity(event.target.value)}
                  />
                </label>
                <label className="auth-field">
                  Job type
                  <select value={type} onChange={(event) => setType(event.target.value)}>
                    <option value="">All job types</option>
                    <option value="full-time">Full time</option>
                    <option value="part-time">Part time</option>
                    <option value="internship">Internship</option>
                    <option value="work-from-home">Work from home</option>
                  </select>
                </label>
              </>
            )}
            <label className="auth-field">
              Use a saved resume (optional)
              <select value={resumeId} onChange={(event) => setResumeId(event.target.value)}>
                <option value="">No resume</option>
                {resumes.data?.items.map((resume) => (
                  <option key={resume._id} value={resume._id}>
                    {resume.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {resumes.isError && (
            <p role="alert">Could not load resumes. You can still search by role.</p>
          )}
          <p className="career-muted">
            For India searches, your entered role and city are sent to Youth4work. Your resume stays
            on this server. Remote feed matching is performed locally.
          </p>
          <button
            className="button primary"
            disabled={(source === 'remote' && interest.trim().length < 2) || results.isFetching}
          >
            {results.isFetching ? 'Searching…' : 'Find openings'}
          </button>
        </form>
      </section>
      {results.isError && (
        <section className="panel document-panel" role="alert">
          <p>{results.error.message}</p>
          <button className="button secondary" onClick={() => results.refetch()}>
            Retry
          </button>
        </section>
      )}
      {results.data && (
        <section className="job-results">
          <div className="job-results-heading">
            <div>
              <span className="eyebrow">YOUR SEARCH RESULTS</span>
              <h2>Recent openings</h2>
            </div>
            <span>{results.data.items.length} on this page</span>
          </div>
          <p className="career-muted">
            Source:{' '}
            {search.source === 'india' ? (
              <a href="https://www.youth4work.com" target="_blank" rel="noreferrer">
                Youth4work
              </a>
            ) : (
              <a href="https://www.arbeitnow.com" target="_blank" rel="noreferrer">
                Arbeitnow
              </a>
            )}
            .{' '}
            {search.source === 'india'
              ? 'Only jobs posted on Youth4work are shown; availability may change.'
              : 'This feed focuses on Europe. Remote roles may have geographic restrictions.'}{' '}
            Skill matches are keyword-based, not a suitability guarantee.
          </p>
          {!results.data.items.length && (
            <div className="panel document-panel">
              <p>No matching openings in this source. Try another role, city or job type.</p>
            </div>
          )}
          <div className="job-list">
            {results.data.items.map((item) => (
              <article className="job-card" key={item.url}>
                <div className="job-card-top">
                  <div>
                    <span className="eyebrow">{results.data.source}</span>
                    <h3>{item.title}</h3>
                    <p className="job-company">{item.company}</p>
                  </div>
                  <span className="job-company-mark" aria-hidden="true">
                    {item.company.slice(0, 1).toUpperCase()}
                  </span>
                </div>
                <div className="job-meta">
                  <span>
                    <MapPin size={15} aria-hidden="true" />
                    {item.location || 'Location not specified'}
                  </span>
                  {(item.type || item.remote) && (
                    <span>
                      <BriefcaseBusiness size={15} aria-hidden="true" />
                      {item.type || 'Remote'}
                    </span>
                  )}
                  {item.experience && <span>{item.experience} years</span>}
                  {item.salary && <span>₹{item.salary} lakh/year</span>}
                </div>
                {item.skillMatches?.length > 0 && (
                  <p className="job-match">In your resume: {item.skillMatches.join(', ')}</p>
                )}
                {item.posted && <p className="career-muted">Posted: {item.posted}</p>}
                <a
                  className="button secondary job-apply"
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  View opening <ExternalLink size={15} aria-hidden="true" />
                </a>
              </article>
            ))}
          </div>
          {search.source === 'india' && (
            <div className="document-actions">
              <button
                className="button secondary"
                disabled={Number(search.page) <= 1 || results.isFetching}
                onClick={() => page(-1)}
              >
                Previous
              </button>
              <span>Page {search.page}</span>
              <button
                className="button secondary"
                disabled={!results.data.hasMore || results.isFetching}
                onClick={() => page(1)}
              >
                Next
              </button>
            </div>
          )}
        </section>
      )}
      {search?.interest && (
        <p>
          More India listings:{' '}
          <a href={indiaLink} target="_blank" rel="noreferrer">
            Search LinkedIn Jobs for {search.interest}
          </a>
          . This opens a search, not a verified listing.
        </p>
      )}
    </main>
  );
}
