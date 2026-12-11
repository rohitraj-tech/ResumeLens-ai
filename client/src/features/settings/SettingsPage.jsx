import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { documentRequest } from '@/features/documents/api';

export function SettingsPage() {
  const { session } = useAuth();
  const client = useQueryClient();
  const [name, setName] = useState(session.data.user.name);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function perform(action, success) {
    setBusy(true);
    setMessage('');
    try {
      await action();
      setMessage(success);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="overview page-width document-page">
      <div className="eyebrow">WORKSPACE / SETTINGS</div>
      <h1>Account settings.</h1>
      {message && <p role="status">{message}</p>}
      <section className="panel document-panel">
        <h2>Profile</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            perform(async () => {
              const data = await documentRequest('/account/profile', {
                method: 'PATCH',
                body: { name }
              });
              client.setQueryData(['session'], data);
            }, 'Profile updated.');
          }}
        >
          <label>
            Name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={80}
            />
          </label>
          <p>Email: {session.data.user.email}</p>
          <button className="button primary" disabled={busy}>
            Save profile
          </button>
        </form>
      </section>
      <section className="panel document-panel">
        <h2>Password</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            perform(async () => {
              await documentRequest('/account/password', {
                method: 'POST',
                body: { currentPassword, newPassword }
              });
              setCurrentPassword('');
              setNewPassword('');
            }, 'Password changed; other sessions were revoked.');
          }}
        >
          <label>
            Current password
            <input
              type="password"
              autoComplete="current-password"
              minLength={8}
              maxLength={72}
              required
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </label>
          <label>
            New password
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </label>
          <button className="button primary" disabled={busy}>
            Change password
          </button>
        </form>
      </section>
      <section className="panel document-panel">
        <h2>Sessions and appearance</h2>
        <button
          className="button secondary"
          disabled={busy}
          onClick={() =>
            perform(
              () =>
                documentRequest('/account/sessions/revoke-others', { method: 'POST', body: {} }),
              'Other sessions revoked.'
            )
          }
        >
          Sign out other sessions
        </button>
        <p>Use the theme switch in the header. Your choice is stored on this device.</p>
      </section>
      <section className="panel document-panel">
        <h2>Data retention</h2>
        <button
          className="button secondary"
          disabled={busy}
          onClick={() =>
            perform(
              () => documentRequest('/account/cache/clear', { method: 'POST', body: {} }),
              'Suggestion cache cleared for future requests.'
            )
          }
        >
          Clear suggestion cache
        </button>
        <p>In-flight suggestions may finish; stale temporary records expire automatically.</p>
        <p>
          Individual analyses, resumes and job descriptions can be deleted in their respective
          libraries. Data sent to an external provider may be retained under that provider's terms
          and cannot be removed by this application.
        </p>
        <p>Full account and workspace deletion are not yet available.</p>
      </section>
    </main>
  );
}
