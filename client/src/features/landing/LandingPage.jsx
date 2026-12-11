import { Check } from 'lucide-react';
import { LandingNavbar } from './LandingNavbar';
import { LandingHero } from './LandingHero';
import { BenefitsSection } from './BenefitsSection';
import { WorkflowSection } from './WorkflowSection';
import { ShowcaseSection } from './ShowcaseSection';
import { EngineeringSection } from './EngineeringSection';
import { LandingClosing } from './LandingClosing';
import './landing-hero.css';
import './landing-sections.css';

export function LandingPage() {
  return (
    <div className="landing">
      <LandingNavbar />
      <main>
        <LandingHero />
        <div className="ticker">
          <div className="page-width ticker-inner">
            <span>BETTER INSIGHT STARTS WITH CONTEXT</span>
            <span>
              <Check size={15} aria-hidden="true" /> Evidence-led feedback
            </span>
            <span>
              <Check size={15} aria-hidden="true" /> Your experience, accurately represented
            </span>
            <span>
              <Check size={15} aria-hidden="true" /> Clear next steps
            </span>
          </div>
        </div>
        <BenefitsSection />
        <WorkflowSection />
        <ShowcaseSection />
        <EngineeringSection />
        <LandingClosing />
      </main>
    </div>
  );
}
