import {
  ArrowUpRight,
  Check,
  FileText,
  ListChecks,
  FlaskConical,
  ScanSearch,
  Sparkles
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Reveal } from './Reveal';

function ShowcaseLink({ to, children }) {
  return (
    <Link className="showcase-link" to={to}>
      {children}
      <ArrowUpRight size={15} aria-hidden="true" />
    </Link>
  );
}
export function ShowcaseSection() {
  return (
    <section className="landing-block page-width" id="showcase">
      <Reveal>
        <div className="landing-section-heading">
          <div>
            <span className="landing-kicker">03 / INSIDE RESUMELENS</span>
            <h2>
              See the thinking.
              <br />
              <span>Shape what’s next.</span>
            </h2>
          </div>
          <p>
            Go from an overview to the exact text behind it, then make improvements that sound like
            you.
          </p>
        </div>
        <article className="showcase-feature">
          <div className="showcase-feature-copy">
            <span className="showcase-index">01 / ANALYSIS DASHBOARD</span>
            <h3>
              Your match,
              <br />
              made visible.
            </h3>
            <p>
              Explore a deterministic score breakdown, requirement coverage and priority
              recommendations in one place.
            </p>
            <ShowcaseLink to="/app/analysis">Open analysis</ShowcaseLink>
          </div>
          <figure className="showcase-screenshot">
            <div className="showcase-window-bar">
              <span>ANALYSIS / OVERVIEW</span>
              <strong>ACTUAL INTERFACE · SYNTHETIC MOCK DATA</strong>
            </div>
            <img
              src="/showcase/analysis-dashboard.png"
              alt="Actual analysis dashboard showing a synthetic mock resume result"
              loading="lazy"
              width="1144"
              height="1445"
            />
            <figcaption>Actual interface with fictional input and mock output.</figcaption>
          </figure>
        </article>
        <div className="showcase-grid">
          <article className="showcase-card showcase-evidence">
            <div className="showcase-card-top">
              <span>02 / EVIDENCE EXPLORER</span>
              <ScanSearch size={18} aria-hidden="true" />
            </div>
            <h3>See what supports a match.</h3>
            <p>Choose a requirement to inspect a verified quotation in the resume snapshot.</p>
            <div className="showcase-evidence-demo" aria-label="Fictional evidence illustration">
              <span>FICTIONAL EXAMPLE</span>
              <p>
                Built an <mark>accessible React interface</mark> for a product team.
              </p>
              <small>
                <Check size={13} aria-hidden="true" /> Example quotation · not proof of ability
              </small>
            </div>
            <ShowcaseLink to="/app/analysis">Explore evidence</ShowcaseLink>
          </article>
          <article className="showcase-card showcase-skills">
            <div className="showcase-card-top">
              <span>03 / SKILL INTELLIGENCE</span>
              <ListChecks size={18} aria-hidden="true" />
            </div>
            <h3>Know what to work on.</h3>
            <p>
              Filter requirements and keep a learning checklist without turning completed tasks into
              experience.
            </p>
            <div className="showcase-skill-demo" aria-label="Fictional skill status illustration">
              <span>
                <i />
                React <small>DIRECT</small>
              </span>
              <span>
                <i />
                Python <small>REVIEW</small>
              </span>
              <p>FICTIONAL EXAMPLE</p>
            </div>
            <ShowcaseLink to="/app/skills">Open skill intelligence</ShowcaseLink>
          </article>
          <article className="showcase-card showcase-studio">
            <div className="showcase-card-top">
              <span>04 / IMPROVEMENT STUDIO</span>
              <Sparkles size={18} aria-hidden="true" />
            </div>
            <h3>Edit with intention.</h3>
            <p>
              Review, accept or reject conservative suggestions, then save a new resume version.
            </p>
            <div className="showcase-edit-demo" aria-label="Fictional editing illustration">
              <span>
                <FileText size={15} aria-hidden="true" /> ORIGINAL
              </span>
              <p>Built accessible interfaces</p>
              <span>
                <Sparkles size={15} aria-hidden="true" /> SUGGESTED FORMAT
              </span>
              <p>Built accessible interfaces.</p>
              <small>FICTIONAL EXAMPLE · REVIEW BEFORE USE</small>
            </div>
            <ShowcaseLink to="/app/studio">Open improvement studio</ShowcaseLink>
          </article>
          <article className="showcase-card showcase-lab">
            <div className="showcase-card-top">
              <span>05 / AI ENGINEERING LAB</span>
              <FlaskConical size={18} aria-hidden="true" />
            </div>
            <h3>Look under the hood.</h3>
            <p>
              Inspect execution stages and run a labeled synthetic mock benchmark. Live provider
              benchmarking is not available.
            </p>
            <div className="showcase-lab-demo" aria-label="Illustrative execution stages">
              <span>EXAMPLE STAGES</span>
              <div>
                <i /> Input normalization <small>→</small>
              </div>
              <div>
                <i /> Provider request <small>→</small>
              </div>
              <div>
                <i /> Evidence verification <small>→</small>
              </div>
            </div>
            <ShowcaseLink to="/app/lab">Open engineering lab</ShowcaseLink>
          </article>
        </div>
      </Reveal>
    </section>
  );
}
