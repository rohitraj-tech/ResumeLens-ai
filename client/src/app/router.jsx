import { Navigate, Route, Routes } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { LandingPage } from '@/features/landing/LandingPage';
import { HomePage } from '@/features/system/HomePage';
import { AuthPage } from '@/features/auth/AuthPage';
import { ProtectedRoute } from '@/features/auth/ProtectedRoute';
import { Workflow } from '@/features/documents/Workflow';
import { Library } from '@/features/documents/Library';
import { SkillsPage } from '@/features/skills/SkillsPage';
import { VersionsPage } from '@/features/versions/VersionsPage';
import { StudioPage } from '@/features/improvements/StudioPage';
import { LabPage } from '@/features/lab/LabPage';
import { HistoryPage } from '@/features/history/HistoryPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { OpportunitiesPage } from '@/features/career/OpportunitiesPage';
const AnalysisPage = lazy(() =>
  import('@/features/analysis/AnalysisPage').then((module) => ({ default: module.AnalysisPage }))
);
export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<AuthPage key="login" mode="login" />} />
      <Route path="/register" element={<AuthPage key="register" mode="register" />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/app" element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="prepare" element={<Workflow />} />
          <Route path="resumes" element={<Library key="resumes" type="resumes" />} />
          <Route path="jobs" element={<Library key="jobs" type="jobs" />} />
          <Route path="skills" element={<SkillsPage />} />
          <Route path="versions" element={<VersionsPage />} />
          <Route path="studio" element={<StudioPage />} />
          <Route path="opportunities" element={<OpportunitiesPage />} />
          <Route path="lab" element={<LabPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route
            path="analysis"
            element={
              <Suspense
                fallback={
                  <main className="overview page-width" role="status">
                    Loading analysis…
                  </main>
                }
              >
                <AnalysisPage />
              </Suspense>
            }
          />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
