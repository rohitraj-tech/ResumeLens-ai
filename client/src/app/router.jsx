import { createBrowserRouter, createRoutesFromElements, Navigate, Route } from 'react-router-dom';
import { createElement, lazy, Suspense } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { LandingPage } from '@/features/landing/LandingPage';
import { HomePage } from '@/features/system/HomePage';
import { AuthPage } from '@/features/auth/AuthPage';
import { ProtectedRoute } from '@/features/auth/ProtectedRoute';
const lazyPage = (load, name) => lazy(() => load().then((module) => ({ default: module[name] })));
const Workflow = lazyPage(() => import('@/features/documents/Workflow'), 'Workflow');
const Library = lazyPage(() => import('@/features/documents/Library'), 'Library');
const SkillsPage = lazyPage(() => import('@/features/skills/SkillsPage'), 'SkillsPage');
const VersionsPage = lazyPage(() => import('@/features/versions/VersionsPage'), 'VersionsPage');
const StudioPage = lazyPage(() => import('@/features/improvements/StudioPage'), 'StudioPage');
const LabPage = lazyPage(() => import('@/features/lab/LabPage'), 'LabPage');
const HistoryPage = lazyPage(() => import('@/features/history/HistoryPage'), 'HistoryPage');
const SettingsPage = lazyPage(() => import('@/features/settings/SettingsPage'), 'SettingsPage');
const OpportunitiesPage = lazyPage(
  () => import('@/features/career/OpportunitiesPage'),
  'OpportunitiesPage'
);
const AnalysisPage = lazyPage(() => import('@/features/analysis/AnalysisPage'), 'AnalysisPage');

function DeferredPage({ component: Component, ...props }) {
  return (
    <Suspense
      fallback={
        <main className="overview page-width" role="status">
          Loading page…
        </main>
      }
    >
      {createElement(Component, props)}
    </Suspense>
  );
}
export const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<AuthPage key="login" mode="login" />} />
      <Route path="/register" element={<AuthPage key="register" mode="register" />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/app" element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="prepare" element={<DeferredPage component={Workflow} />} />
          <Route
            path="resumes"
            element={<DeferredPage key="resumes" component={Library} type="resumes" />}
          />
          <Route
            path="jobs"
            element={<DeferredPage key="jobs" component={Library} type="jobs" />}
          />
          <Route path="skills" element={<DeferredPage component={SkillsPage} />} />
          <Route path="versions" element={<DeferredPage component={VersionsPage} />} />
          <Route path="studio" element={<DeferredPage component={StudioPage} />} />
          <Route path="opportunities" element={<DeferredPage component={OpportunitiesPage} />} />
          <Route path="lab" element={<DeferredPage component={LabPage} />} />
          <Route path="history" element={<DeferredPage component={HistoryPage} />} />
          <Route path="settings" element={<DeferredPage component={SettingsPage} />} />
          <Route path="analysis" element={<DeferredPage component={AnalysisPage} />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </>
  )
);
