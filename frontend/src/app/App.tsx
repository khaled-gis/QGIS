import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { AppLayout } from '@/components/layout/AppLayout';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { setUnauthorizedHandler } from '@/lib/axios';
import { queryClient } from '@/lib/queryClient';

const LoginPage = lazy(() =>
  import('@/features/auth/components/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const DashboardPage = lazy(() =>
  import('@/features/dashboard/components/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const InteractiveMapPage = lazy(() =>
  import('@/features/map/components/InteractiveMapPage').then((m) => ({
    default: m.InteractiveMapPage,
  })),
);
const TargetsPage = lazy(() =>
  import('@/features/targets/components/TargetsPage').then((m) => ({ default: m.TargetsPage })),
);
const TargetDetailPage = lazy(() =>
  import('@/features/targets/components/TargetDetailPage').then((m) => ({
    default: m.TargetDetailPage,
  })),
);
const EventsPage = lazy(() =>
  import('@/features/events/components/EventsPage').then((m) => ({ default: m.EventsPage })),
);
const TracksPage = lazy(() =>
  import('@/features/tracks/components/TracksPage').then((m) => ({ default: m.TracksPage })),
);
const CellsPage = lazy(() =>
  import('@/features/cells/components/CellsPage').then((m) => ({ default: m.CellsPage })),
);
const QaIssuesPage = lazy(() =>
  import('@/features/qa/components/QaIssuesPage').then((m) => ({ default: m.QaIssuesPage })),
);
const ReportsPage = lazy(() =>
  import('@/features/reports/components/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
const ImportSyncPage = lazy(() =>
  import('@/features/import/components/ImportSyncPage').then((m) => ({
    default: m.ImportSyncPage,
  })),
);

function AppRoutes() {
  const navigate = useNavigate();

  useEffect(() => {
    setUnauthorizedHandler(() => {
      navigate('/login', { replace: true });
    });
  }, [navigate]);

  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#070d19] text-white">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
          <p className="text-xs font-bold text-slate-300">خالد نظم المعلومات الجغرافية (GIS)...</p>
        </div>
      }
    >
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          {/* Full-screen Google-Maps-style home experience! */}
          <Route path="/" element={<InteractiveMapPage />} />
          <Route path="/map" element={<InteractiveMapPage />} />

          {/* Optional secondary views accessible from the floating menu */}
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/targets" element={<TargetsPage />} />
            <Route path="/targets/:id" element={<TargetDetailPage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/tracks" element={<TracksPage />} />
            <Route path="/cells" element={<CellsPage />} />
            <Route path="/qa" element={<QaIssuesPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/import" element={<ImportSyncPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <AppRoutes />
            <Toaster position="top-center" richColors dir="rtl" />
          </BrowserRouter>
        </QueryClientProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
export default App;
