import { createElement } from 'react';
import { ClipboardList, FileSearch, FileUp, ListChecks, ShieldCheck } from 'lucide-react';
import { Reveal } from './Reveal';

const steps = [
  { title: 'Upload resume', copy: 'Add a PDF, DOCX or your own text.', icon: FileUp },
  {
    title: 'Enter job description',
    copy: 'Give the analysis a role to compare.',
    icon: ClipboardList
  },
  { title: 'AI analysis', copy: 'Run a labeled mock or configured Gemini.', icon: FileSearch },
  {
    title: 'Verify evidence',
    copy: 'Inspect source quotations and uncertainty.',
    icon: ShieldCheck
  },
  { title: 'Improve with care', copy: 'Review suggestions and save a version.', icon: ListChecks }
];
export function WorkflowSection() {
  return (
    <section className="landing-workflow" id="workflow">
      <div className="page-width">
        <Reveal>
          <div className="landing-section-heading">
            <div>
              <span className="landing-kicker">02 / THE PROCESS</span>
              <h2>
                From a document
                <br />
                <span>to direction.</span>
              </h2>
            </div>
            <p>Five clear steps, with your own experience at the center of every decision.</p>
          </div>
          <ol className="workflow-path">
            {steps.map(({ title, copy, icon: Icon }, index) => (
              <li key={title}>
                <div className="workflow-node">
                  {createElement(Icon, { size: 21, 'aria-hidden': true })}
                  <span>0{index + 1}</span>
                </div>
                <h3>{title}</h3>
                <p>{copy}</p>
              </li>
            ))}
          </ol>
          <p className="landing-footnote">
            Provider availability depends on configuration. You choose whether to use an external AI
            provider.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
