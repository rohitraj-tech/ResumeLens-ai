import { useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { Brand, ThemeButton } from '@/components/shared/Brand';
import { Button } from '@/components/ui/Button';
import { AuthIllustration } from './AuthIllustration';
import { useAuth } from './AuthContext';
import './auth.css';

export function AuthPage({ mode }) {
  const register = mode === 'register';
  const { session, authenticate } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination =
    typeof location.state?.from === 'string' && /^\/app(?:[/?#]|$)/.test(location.state.from)
      ? location.state.from
      : '/app';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [validation, setValidation] = useState('');
  const submitting = useRef(false);

  if (session.data?.user) return <Navigate to={destination} replace />;

  function clearError() {
    setValidation('');
    if (authenticate.error) authenticate.reset();
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    clearError();
    if (register && !name.trim()) return setValidation('Please enter your name.');
    if (password.length < 8 || new TextEncoder().encode(password).length > 72)
      return setValidation('Password must be at least 8 characters and at most 72 bytes.');
    submitting.current = true;
    try {
      await authenticate.mutateAsync({
        action: mode,
        values: { ...(register ? { name: name.trim() } : {}), email: email.trim(), password }
      });
      navigate(destination, { replace: true });
    } catch {
      // The mutation exposes the server's safe error message.
    } finally {
      submitting.current = false;
    }
  }

  const serverDetails = authenticate.error?.fieldErrors;
  const serverMessage = serverDetails && Object.values(serverDetails).flat().find(Boolean);
  const error = validation || serverMessage || authenticate.error?.message;

  return (
    <div className="auth-layout auth-experience">
      <header className="auth-header">
        <Link to="/" aria-label="ResumeLens AI home">
          <Brand />
        </Link>
        <div className="auth-header-actions">
          <Link to="/" className="auth-home">
            <ArrowLeft size={15} /> Home
          </Link>
          <ThemeButton />
        </div>
      </header>
      <main className="auth-main">
        <div className="auth-intro">
          <span className="eyebrow">A CLEARER WAY FORWARD / 01</span>
          <h1>
            Your story.
            <br />
            <span>More clearly told.</span>
          </h1>
          <p>
            Turn your experience into meaningful insights, grounded in the evidence you provide.
          </p>
          <AuthIllustration />
          <div className="auth-intro-caption">
            <span>RESUMELENS AI</span>
            <span>UNDERSTAND YOUR FIT. IMPROVE WITH EVIDENCE.</span>
          </div>
        </div>
        <section className="auth-card" aria-labelledby="auth-title">
          <Link className="auth-back" to="/">
            <ArrowLeft size={15} /> Back to home
          </Link>
          <div className="eyebrow">
            {register ? 'YOUR WORKSPACE AWAITS' : 'PICK UP WHERE YOU LEFT OFF'}
          </div>
          <h2 id="auth-title">{register ? 'Create your account.' : 'Welcome back.'}</h2>
          <p>
            {register
              ? 'A little more clarity starts here.'
              : 'Sign in to continue to your workspace.'}
          </p>
          <form onSubmit={submit} aria-busy={authenticate.isPending}>
            {register && (
              <label className="auth-field">
                Name
                <input
                  autoComplete="name"
                  maxLength={80}
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearError();
                  }}
                  required
                />
              </label>
            )}
            <label className="auth-field">
              Email address
              <input
                type="email"
                autoComplete="email"
                maxLength={254}
                placeholder="you@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearError();
                }}
                required
              />
            </label>
            <label className="auth-field">
              Password
              <span className="password-wrap">
                <input
                  type={visible ? 'text' : 'password'}
                  autoComplete={register ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearError();
                  }}
                  required
                  minLength={8}
                  aria-describedby={register ? 'password-hint' : undefined}
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={visible ? 'Hide password' : 'Show password'}
                  aria-pressed={visible}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
            {register && (
              <small id="password-hint" className="auth-hint">
                At least 8 characters, up to 72 bytes.
              </small>
            )}
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            <Button type="submit" className="full auth-submit" disabled={authenticate.isPending}>
              {authenticate.isPending ? (
                <>
                  <LoaderCircle className="auth-spinner" size={17} /> Please wait…
                </>
              ) : (
                <>
                  {register ? 'Create account' : 'Sign in'} <ArrowRight size={16} />
                </>
              )}
            </Button>
          </form>
          <div className="auth-switch">
            {register ? 'Already have an account?' : 'New to ResumeLens?'}{' '}
            <Link state={{ from: destination }} to={register ? '/login' : '/register'}>
              {register ? 'Sign in' : 'Create an account'} <ArrowRight size={14} />
            </Link>
          </div>
          <p className="auth-privacy-note">
            Your workspace, your story. Review every suggestion before using it.
          </p>
        </section>
      </main>
    </div>
  );
}
