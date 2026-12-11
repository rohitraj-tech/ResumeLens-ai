import {
  ArrowDownRight,
  Braces,
  ChartNoAxesCombined,
  FileCheck2,
  Fingerprint,
  ScanSearch,
  Sparkles
} from 'lucide-react';
import { Reveal } from './Reveal';

export function BenefitsSection() {
  return (
    <section className="landing-block page-width" id="features">
      <Reveal>
        <div className="landing-section-heading">
          <div>
            <span className="landing-kicker">01 / THE ADVANTAGE</span>
            <h2>
              More context.
              <br />
              <span>Less guesswork.</span>
            </h2>
          </div>
          <p>
            A better match starts with seeing the whole picture. Understand your resume against a
            real job description, one piece of evidence at a time.
          </p>
        </div>
        <div className="benefit-grid">
          <article className="benefit-lead">
            <div className="benefit-number">
              01 / EXPLAINABLE AI <Sparkles size={17} aria-hidden="true" />
            </div>
            <div className="benefit-lead-body">
              <div>
                <h3>
                  Insights with
                  <br />a reason attached.
                </h3>
                <p>
                  Configured AI can identify requirements and connect them to resume evidence. Every
                  suggestion stays open to your review.
                </p>
              </div>
              <div className="benefit-quote" aria-label="Fictional evidence example">
                <span>EXAMPLE / EVIDENCE</span>
                <p>
                  “Built an <mark>accessible interface</mark> for a product team.”
                </p>
                <small>Quotation shown for illustration</small>
              </div>
            </div>
          </article>
          <article className="benefit-match">
            <div className="benefit-number">
              02 / ROLE MATCHING <ScanSearch size={17} aria-hidden="true" />
            </div>
            <div className="benefit-diagram" aria-hidden="true">
              <span>YOUR RESUME</span>
              <ArrowDownRight size={19} />
              <span>JOB DESCRIPTION</span>
            </div>
            <h3>Make the connection.</h3>
            <p>Compare your experience with the role you want and see where they align.</p>
          </article>
          <article className="benefit-item">
            <FileCheck2 size={20} aria-hidden="true" />
            <span>03 / EVIDENCE</span>
            <h3>Verify the source.</h3>
            <p>
              See exact quotations when supporting text can be verified. Text presence is not proof
              of ability.
            </p>
          </article>
          <article className="benefit-item">
            <Fingerprint size={20} aria-hidden="true" />
            <span>04 / SKILL GAPS</span>
            <h3>Find the gaps.</h3>
            <p>
              Review missing, related or uncertain requirements without adding skills you do not
              have.
            </p>
          </article>
          <article className="benefit-item">
            <ChartNoAxesCombined size={20} aria-hidden="true" />
            <span>05 / SCORING</span>
            <h3>A score with a method.</h3>
            <p>
              A deterministic weighted estimate gives you a reproducible breakdown, not an ATS
              certification.
            </p>
          </article>
          <article className="benefit-item">
            <Braces size={20} aria-hidden="true" />
            <span>06 / IMPROVEMENT</span>
            <h3>Stay in control.</h3>
            <p>
              Review conservative wording suggestions and save a new version only when you choose.
            </p>
          </article>
        </div>
      </Reveal>
    </section>
  );
}
