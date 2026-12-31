import { Navigate, Outlet } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { useAuth } from '@/features/auth/hooks/useAuth';

export function ProtectedRoute() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#070d19] p-6 text-white">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 shadow-xl shadow-amber-500/20">
          <Compass className="h-7 w-7 animate-spin" style={{ animationDuration: '3s' }} />
        </div>
        <div className="text-center">
          <p className="text-sm font-extrabold">خالد نظم المعلومات الجغرافية (GIS)</p>
          <p className="mt-1 text-xs text-slate-400">جاري التحقق من الجلسة...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
