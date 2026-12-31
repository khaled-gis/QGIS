import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  FileText,
  Globe,
  Layers,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Moon,
  Route,
  Sun,
  Upload,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useUiStore } from '@/stores/uiStore';
import { Badge, Button } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

const navItems = [
  { to: '/', label: 'الخريطة التفاعلية', icon: Map, end: true },
  { to: '/dashboard', label: 'لوحة القيادة', icon: LayoutDashboard },
  { to: '/targets', label: 'الأهداف والمواقع', icon: Users },
  { to: '/events', label: 'الأحداث واللقاءات', icon: CalendarClock },
  { to: '/tracks', label: 'المسارات والحركة', icon: Route },
  { to: '/cells', label: 'الخلايا والنطاقات', icon: Layers },
  { to: '/qa', label: 'جودة البيانات (QA)', icon: AlertTriangle },
  { to: '/import', label: 'استيراد ومزامنة', icon: Upload },
  { to: '/reports', label: 'الأطلس والتقارير', icon: FileText },
];

export function AppLayout() {
  const { user, dataSource, logout } = useAuth();
  const { theme, dir, sidebarOpen, toggleTheme, toggleDir, setSidebarOpen } = useUiStore();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await logout();
    toast.success('تم تسجيل الخروج بنجاح');
    navigate('/login');
  };

  // Close mobile sidebar drawer on Escape
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen, setSidebarOpen]);

  return (
    <div className="flex min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      <AnimatePresence>
        {sidebarOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-30 bg-slate-950/45 backdrop-blur-xs lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        ) : null}
      </AnimatePresence>

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 start-0 z-40 flex flex-col border-e border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] transition-all duration-200 dark:border-slate-800 dark:bg-slate-900 lg:static lg:pb-0 lg:pt-0',
          sidebarOpen ? 'w-[min(16rem,calc(100vw-2.5rem))] translate-x-0 lg:w-64' : 'w-0 -translate-x-full overflow-hidden lg:w-16 lg:translate-x-0',
        )}
      >
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-4 dark:border-slate-800">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-amber-400 dark:bg-amber-500 dark:text-slate-950">
            <Activity className="h-5 w-5" />
          </div>
          {sidebarOpen ? (
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold leading-tight">خالد نظم المعلومات الجغرافية</div>
              <div className="truncate text-[10.5px] font-semibold text-amber-600 dark:text-amber-400">
                (GIS) · الأطلس التفاعلي
              </div>
            </div>
          ) : null}
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors',
                    isActive
                      ? 'bg-slate-900 text-amber-400 dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {sidebarOpen ? <span className="truncate">{item.label}</span> : null}
              </NavLink>
            );
          })}
        </nav>

        {sidebarOpen ? (
          <div className="border-t border-slate-200 p-3 dark:border-slate-800">
            <div className="rounded-lg bg-slate-100 p-2.5 text-xs dark:bg-slate-800/70">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-700 dark:text-slate-200">مصدر البيانات</span>
                <Badge tone={dataSource === 'mongodb' ? 'green' : 'amber'}>
                  {dataSource === 'mongodb' ? 'MongoDB' : 'Seed (مؤقت)'}
                </Badge>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {dataSource === 'mongodb'
                  ? 'متصل بقاعدة بيانات MongoDB.'
                  : 'يعمل من seed_data حتى ربط MONGODB_URI.'}
              </p>
            </div>
          </div>
        ) : null}
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white/90 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:px-6 lg:px-8 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label="تبديل القائمة الجانبية"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">
              <span className="font-extrabold text-slate-800 dark:text-slate-100">خالد نظم المعلومات الجغرافية (GIS)</span>
              {' · '}
              الإحداثيات: <span className="font-bold text-slate-700 dark:text-slate-200">WGS 84</span>
              {' · '}
              <span className="font-bold text-slate-700 dark:text-slate-200" dir="ltr">2026-11-18 → 2026-12-24</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={toggleDir} title="تبديل RTL / LTR">
              <Globe className="h-4 w-4" />
              <span className="sr-only">{dir}</span>
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleTheme} title="تبديل الوضع الليلي">
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>
            {user ? (
              <div className="ms-2 flex items-center gap-2 border-s border-slate-200 ps-3 dark:border-slate-700">
                <div className="hidden text-end sm:block">
                  <div className="text-xs font-bold">{user.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{user.role}</div>
                </div>
                <Button variant="outline" size="sm" onClick={handleLogout}>
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">خروج</span>
                </Button>
              </div>
            ) : null}
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-5 lg:px-8 lg:py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="min-w-0"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
