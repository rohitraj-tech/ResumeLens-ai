import { useState } from 'react';
import { Link } from 'react-router-dom';
import { documentRequest } from '@/features/documents/api';
import { useQueryClient } from '@tanstack/react-query';

const fields = [
  { name: 'name', label: 'Full name', required: true },
  {
    name: 'contact',
    label: 'Contact details',
    placeholder: 'Email, phone, location or links you want to include'
  },
  { name: 'target', label: 'Target role', placeholder: 'For example, frontend developer' },
  {
    name: 'summary',
    label: 'Professional summary',
    multiline: true,
    placeholder: 'Describe your background in your own words'
  },
  {
    name: 'skills',
    label: 'Skills',
    multiline: true,
    placeholder: 'List only skills you actually have'
  },
  {
    name: 'experience',
    label: 'Experience',
    multiline: true,
    placeholder: 'Roles, organizations, dates and responsibilities'
  },
  {
    name: 'projects',
    label: 'Projects',
    multiline: true,
    placeholder: 'What you built and your actual contributions'
  },
  {
    name: 'education',
    label: 'Education',
    multiline: true,
    placeholder: 'Qualifications, institutions and dates'
  }
];
export function buildResume(data) {
  return [
    data.name.trim(),
    data.contact.trim(),
    data.target.trim(),
    ...[
      ['SUMMARY', data.summary],
      ['SKILLS', data.skills],
      ['EXPERIENCE', data.experience],
      ['PROJECTS', data.projects],
      ['EDUCATION', data.education]
    ].flatMap(([title, value]) => (value.trim() ? [`\n${title}\n${value.trim()}`] : []))
  ]
    .filter(Boolean)
    .join('\n');
}
export function ResumeBuilder() {
  const client = useQueryClient();
  const [data, setData] = useState(Object.fromEntries(fields.map(({ name }) => [name, ''])));
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setBusy(true);
    setError('');
    try {
      await documentRequest('/resumes', {
        method: 'POST',
        body: { name: `${data.name.trim()} resume`.slice(0, 160), text: draft }
      });
      await Promise.all([
        client.invalidateQueries({ queryKey: ['studio-options'] }),
        client.invalidateQueries({ queryKey: ['career-resumes'] }),
        client.invalidateQueries({ queryKey: ['resumes'] })
      ]);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel document-panel">
      <h2>Build a resume from your details</h2>
      <p>
        Tell us what is true. The draft uses your words; leave anything unknown blank. After saving,
        use Improvement Studio for AI wording suggestions.
      </p>
      <div className="studio-grid">
        <div>
          {fields.map(({ name, label, multiline, ...props }) => (
            <label className="auth-field" key={name}>
              {label}
              {multiline ? (
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={data[name]}
                  {...props}
                  onChange={(event) => {
                    setData({ ...data, [name]: event.target.value });
                    setSaved(false);
                  }}
                />
              ) : (
                <input
                  maxLength={160}
                  value={data[name]}
                  {...props}
                  onChange={(event) => {
                    setData({ ...data, [name]: event.target.value });
                    setSaved(false);
                  }}
                />
              )}
            </label>
          ))}
          <button
            className="button secondary"
            disabled={!data.name.trim()}
            onClick={() => {
              setDraft(buildResume(data));
              setSaved(false);
              setError('');
            }}
          >
            Create draft
          </button>
        </div>
        <div>
          <label className="auth-field">
            Review and edit your draft
            <textarea
              rows={24}
              maxLength={30000}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                setSaved(false);
              }}
            />
          </label>
          <button
            className="button primary"
            disabled={!data.name.trim() || !draft.trim() || busy || saved}
            onClick={save}
          >
            {busy ? 'Saving…' : 'Save to resume library'}
          </button>
          {saved && (
            <p role="status">
              Saved. <Link to="/app/studio">Open Improvement Studio for AI suggestions</Link>.
            </p>
          )}
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
