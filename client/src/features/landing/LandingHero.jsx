import { ArrowDownRight, ArrowRight, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { HeroPreview } from './HeroPreview';

export function LandingHero() {
  return (
    <section className="hero-stage page-width" aria-labelledby="hero-title">
      <div className="hero-stage-copy">
        <div className="hero-eyebrow hero-reveal">
          <Sparkles size={13} aria-hidden="true" /> AI-POWERED CAREER INTELLIGENCE
        </div>
        <h1 id="hero-title" className="hero-reveal hero-reveal-title">
          Your resume deserves <span>more than a score.</span>
        </h1>
        <p className="hero-reveal hero-reveal-description">
          Understand your fit. Improve with evidence. Turn your resume and a job description into
          clear insights you can actually use.
        </p>
        <div className="hero-stage-actions hero-reveal hero-reveal-actions">
          <Link className="button primary hero-action" to="/app/prepare">
            Analyze Resume <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <a className="button secondary hero-action" href="#demo-preview">
            Explore Demo <ArrowDownRight size={17} aria-hidden="true" />
          </a>
        </div>
        <div className="hero-stage-note hero-reveal hero-reveal-note">
          <span aria-hidden="true" /> Built for clarity, grounded in your story.
        </div>
      </div>
      <HeroPreview />
    </section>
  );
}
