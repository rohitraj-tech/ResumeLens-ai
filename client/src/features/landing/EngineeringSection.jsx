import { createElement } from 'react';
import { ArrowUpRight, Braces, Database, Layers3, ScanSearch, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Reveal } from './Reveal';

const nodes = [
  { label: '01 / INTERFACE', title: 'React', detail: 'Workspace & evidence', icon: Layers3 },
  { label: '02 / APPLICATION', title: 'Node + Express', detail: 'API & validation', icon: Braces },
  { label: '03 / DATA', title: 'MongoDB', detail: 'Owner-scoped records', icon: Database },
  {
    label: '04 / INTELLIGENCE',
    title: 'Mock or Gemini',
    detail: 'Configurable provider',
    icon: ScanSearch
  }
];
export function EngineeringSection() {
  return (
    <section className="landing-engineering" id="engineering">
      <div className="page-width">
        <Reveal>
          <div className="engineering-header">
            <div>
              <span className="landing-kicker">04 / THE ENGINEERING</span>
              <h2>
                Built to explain.
                <br />
                <span>Designed to extend.</span>
              </h2>
            </div>
            <div>
              <p>
                A modular MERN application with validation at the boundary and a clear path from
                input to evidence.
              </p>
              <Link className="showcase-link" to="/app/lab">
                Explore engineering lab <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div
            className="architecture-map"
            aria-label="Architecture: React connects to Express, MongoDB and the configured AI provider"
          >
            <div className="architecture-heading">
              <span>SYSTEM / OVERVIEW</span>
              <span>MODULAR MONOLITH</span>
            </div>
            <div className="architecture-nodes">
              {nodes.map(({ label, title, detail, icon: Icon }) => (
                <div className="architecture-node" key={title}>
                  {createElement(Icon, { size: 20, 'aria-hidden': true })}
                  <span>{label}</span>
                  <strong>{title}</strong>
                  <small>{detail}</small>
                </div>
              ))}
            </div>
            <div className="architecture-worker">
              <ShieldCheck size={18} aria-hidden="true" />
              <div>
                <strong>Background work &amp; cache</strong>
                <p>
                  BullMQ uses a separate durable queue locally; suggestion caching uses a separate
                  store. Analysis-result caching and complete recovery remain unfinished.
                </p>
              </div>
            </div>
          </div>
          <p className="engineering-note">
            Provider output is schema-validated and quotations are checked against source text.
            Verification does not establish professional ability.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
