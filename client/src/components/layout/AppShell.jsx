import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BookOpen,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  ChevronLeft,
  CircleHelp,
  FileClock,
  FilePlus2,
  FlaskConical,
  LayoutDashboard,
  Menu,
  PanelLeft,
  Settings,
  X
} from 'lucide-react';
import { Brand, ThemeButton } from '@/components/shared/Brand';
import { useAuth } from '@/features/auth/AuthContext';
import './workspace.css';
const routeLabels = {
  '/app': 'Overview',
  '/app/prepare': 'Prepare inputs',
  '/app/resumes': 'Resume library',
  '/app/jobs': 'Job descriptions',
  '/app/analysis': 'Analysis',
  '/app/skills': 'Skill Intelligence',
  '/app/versions': 'Resume versions',
  '/app/studio': 'Improvement Studio',
  '/app/opportunities': 'Job opportunities',
  '/app/lab': 'AI Engineering Lab',
  '/app/history': 'History & reports',
  '/app/settings': 'Settings'
};
export function AppShell() {
  const { session, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const close = (event) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [mobileOpen]);
  return (
    <div className={`workspace ${collapsed ? 'is-collapsed' : ''}`}>
      {mobileOpen && (
        <button
          className="mobile-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        id="workspace-navigation"
        className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Workspace navigation"
      >
        <div className="sidebar-top">
          <Link to="/" aria-label="ResumeLens AI home">
            <Brand compact={collapsed && !mobileOpen} />
          </Link>
          <button
            className="icon-button desktop-collapse"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? <PanelLeft size={18} /> : <ChevronLeft size={18} />}
          </button>
          <button
            className="icon-button mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <div className="sidebar-label">{!collapsed && 'WORKSPACE'}</div>
        <NavLink
          className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          to="/app"
          end
          onClick={() => setMobileOpen(false)}
          title="Overview"
        >
          <LayoutDashboard size={18} />
          <span>Overview</span>
        </NavLink>
        <NavLink
          className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          to="/app/prepare"
          onClick={() => setMobileOpen(false)}
          title="Prepare inputs"
        >
          <FilePlus2 size={18} />
          <span>Prepare inputs</span>
        </NavLink>
        <NavLink
          className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          to="/app/resumes"
          onClick={() => setMobileOpen(false)}
          title="Resume library"
        >
          <FileClock size={18} />
          <span>Resume library</span>
        </NavLink>
        <NavLink
          className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          to="/app/jobs"
          onClick={() => setMobileOpen(false)}
          title="Job descriptions"
        >
          <BookOpen size={18} />
          <span>Job descriptions</span>
        </NavLink>
        <NavLink
          className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          to="/app/analysis"
          onClick={() => setMobileOpen(false)}
          title="Analysis"
        >
          <ChartNoAxesCombined size={18} />
          <span>Analysis</span>
        </NavLink>
        <NavLink
          className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          to="/app/skills"
          onClick={() => setMobileOpen(false)}
          title="Skill Intelligence"
        >
          <ChartNoAxesCombined size={18} />
          <span>Skill Intelligence</span>
        </NavLink>
        <NavLink
          className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          to="/app/versions"
          onClick={() => setMobileOpen(false)}
          title="Resume versions"
        >
          <FileClock size={18} />
          <span>Resume versions</span>
        </NavLink>
        <NavLink
          className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          to="/app/studio"
          onClick={() => setMobileOpen(false)}
          title="Improvement Studio"
        >
          <FlaskConical size={18} />
          <span>Improvement Studio</span>
        </NavLink>
        <NavLink
          className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          to="/app/opportunities"
          onClick={() => setMobileOpen(false)}
          title="Job opportunities"
        >
          <BriefcaseBusiness size={18} />
          <span>Job opportunities</span>
        </NavLink>
        <NavLink
          className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          to="/app/lab"
          onClick={() => setMobileOpen(false)}
          title="AI Engineering Lab"
        >
          <FlaskConical size={18} />
          <span>AI Engineering Lab</span>
        </NavLink>
        <NavLink
          className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          to="/app/history"
          onClick={() => setMobileOpen(false)}
          title="History and reports"
        >
          <FileClock size={18} />
          <span>History &amp; reports</span>
        </NavLink>
        <NavLink
          className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          to="/app/settings"
          onClick={() => setMobileOpen(false)}
          title="Settings"
        >
          <Settings size={18} />
          <span>Settings</span>
        </NavLink>
        <div className="sidebar-bottom">
          <CircleHelp size={17} />
          <span>Built for clarity.</span>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="workspace-header">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation"
            aria-expanded={mobileOpen}
            aria-controls="workspace-navigation"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={20} />
          </button>
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link to="/app">Workspace</Link>
            <span>/</span>
            <strong aria-current="page">{routeLabels[location.pathname] || 'Workspace'}</strong>
          </nav>
          <ThemeButton />
          <details className="user-menu">
            <summary aria-label="User menu">
              <span className="user-avatar">
                {session.data.user.name.slice(0, 1).toUpperCase()}
              </span>
              <span>{session.data.user.name}</span>
            </summary>
            <div className="user-dropdown">
              <strong>{session.data.user.name}</strong>
              <small>{session.data.user.email}</small>
              {logout.error && <p role="alert">Could not sign out. Please try again.</p>}
              <button onClick={() => logout.mutate()} disabled={logout.isPending}>
                {logout.isPending ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          </details>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
