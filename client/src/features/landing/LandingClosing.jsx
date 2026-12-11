import { ArrowRight, ArrowUpRight, ChevronDown, LockKeyhole, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Brand } from '@/components/shared/Brand';
import { Reveal } from './Reveal';

const faqs = [
  [
    'What is ResumeLens AI?',
    'ResumeLens AI helps you compare a resume with a job description, inspect supporting evidence and review possible improvements.'
  ],
  [
    'Is resume analysis available now?',
    'You can save inputs and run a labeled mock simulation. Gemini analysis is available only when configured by an administrator and you consent to sending data.'
  ],
  [
    'Is this an ATS score or hiring prediction?',
    'No. The result is a deterministic estimate based on the validated analysis, not an official ATS score, proof of ability or a prediction of hiring.'
  ],
  [
    'Will ResumeLens invent experience for me?',
    'AI can make mistakes. Review all suggestions carefully and include only skills, experience and achievements that are true.'
  ],
  [
    'How is my resume handled?',
    'The application extracts and stores resume text in your account rather than retaining the original upload. Analysis snapshots can remain after the original resume is deleted.'
  ],
  [
    'Is my resume sent to an external AI provider?',
    'Mock mode runs on the application server without an AI-provider request. If Gemini is configured and you consent, the resume and job description are sent to Google after best-effort contact masking; other personal details can remain.'
  ]
];
export function LandingClosing() {
  return (
    <>
      <section className="landing-privacy page-width" id="privacy">
        <Reveal className="privacy-layout">
          <div className="privacy-copy">
            <span className="landing-kicker">05 / YOUR DATA</span>
            <h2>
              Your story.
              <br />
              <span>Your decisions.</span>
            </h2>
            <p>
              Resumes are personal. Your saved documents and analyses are scoped to your account,
              and you decide whether to send information to an external provider.
            </p>
            <Link className="showcase-link" to="/register">
              Create your workspace <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="privacy-details">
            <article>
              <LockKeyhole size={20} aria-hidden="true" />
              <div>
                <h3>Processed with care</h3>
                <p>
                  Uploads are parsed into text; original files are not retained. Analysis snapshots
                  may remain until the analysis is deleted.
                </p>
              </div>
            </article>
            <article>
              <ShieldCheck size={20} aria-hidden="true" />
              <div>
                <h3>Consent before external AI</h3>
                <p>
                  Mock mode runs on the application server without an AI-provider request. If
                  configured, Gemini receives your inputs only with consent. Contact masking is best
                  effort, and other personal details may remain.
                </p>
                <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">
                  Review Google terms <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </div>
            </article>
            <small>
              Full account deletion is not yet available. External provider retention is outside
              this application’s control.
            </small>
          </div>
        </Reveal>
      </section>
      <section className="landing-faq page-width" id="faq">
        <Reveal className="landing-faq-grid">
          <div>
            <span className="landing-kicker">06 / GOOD TO KNOW</span>
            <h2>
              Questions,
              <br />
              <span>answered.</span>
            </h2>
            <p>A little more context before you begin.</p>
          </div>
          <div className="landing-faq-list">
            {faqs.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <ChevronDown size={18} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </Reveal>
      </section>
      <section className="landing-cta page-width">
        <Reveal className="landing-cta-inner">
          <div>
            <span className="landing-kicker">THE NEXT CHAPTER IS YOURS</span>
            <h2>
              Bring your experience.
              <br />
              <span>Find your direction.</span>
            </h2>
            <p>A clearer view of your next opportunity starts here.</p>
          </div>
          <Link className="button primary landing-cta-button" to="/app/prepare">
            Analyze your resume <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </Reveal>
      </section>
      <footer className="landing-footer page-width">
        <div>
          <Link to="/" aria-label="ResumeLens AI home">
            <Brand />
          </Link>
          <p>Understand your fit. Improve with evidence.</p>
        </div>
        <nav aria-label="Footer navigation">
          <a href="#features">Features</a>
          <a href="#workflow">How it works</a>
          <a href="#engineering">Engineering</a>
          <a href="#faq">FAQ</a>
          <Link to="/login">Sign in</Link>
        </nav>
        <span>© {new Date().getFullYear()} ResumeLens AI</span>
      </footer>
    </>
  );
}
