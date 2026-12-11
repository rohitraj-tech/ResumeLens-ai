import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { Brand, ThemeButton } from '@/components/shared/Brand';

const links = [
  { label: 'Features', href: '#features' },
  { label: 'How It Works', href: '#workflow' },
  { label: 'Engineering', to: '/app/lab' },
  { label: 'FAQ', href: '#faq' }
];
function NavigationLinks({ close }) {
  return links.map(({ label, href, to }) =>
    to ? (
      <Link key={label} to={to} onClick={close}>
        {label}
      </Link>
    ) : (
      <a key={label} href={href} onClick={close}>
        {label}
      </a>
    )
  );
}
export function LandingNavbar() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  function handleKeyDown(event) {
    if (event.key === 'Escape' && open) {
      setOpen(false);
      buttonRef.current?.focus();
    }
  }
  return (
    <header className="marketing-header" onKeyDown={handleKeyDown}>
      <div className="marketing-nav page-width">
        <Link to="/" aria-label="ResumeLens AI home">
          <Brand />
        </Link>
        <nav className="marketing-links" aria-label="Main navigation">
          <NavigationLinks />
        </nav>
        <div className="marketing-actions">
          <ThemeButton />
          <Link className="marketing-signin" to="/login">
            Sign In
          </Link>
          <Link className="button primary marketing-get-started" to="/register">
            Get Started <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <button
          ref={buttonRef}
          className="icon-button marketing-menu-toggle"
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="marketing-mobile-menu"
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      <nav
        id="marketing-mobile-menu"
        className="marketing-mobile-menu"
        aria-label="Mobile navigation"
        hidden={!open}
      >
        <NavigationLinks close={() => setOpen(false)} />
        <div className="marketing-mobile-actions">
          <Link to="/login" onClick={() => setOpen(false)}>
            Sign In
          </Link>
          <Link className="button primary" to="/register" onClick={() => setOpen(false)}>
            Get Started <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </nav>
    </header>
  );
}
