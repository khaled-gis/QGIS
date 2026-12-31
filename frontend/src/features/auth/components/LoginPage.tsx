import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Compass, Eye, EyeOff, Loader2, Lock, ShieldCheck, User } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { Button, Input } from '@/components/ui/primitives';

const loginFormSchema = z.object({
  username: z.string().trim().min(3, 'أدخل اسم المستخدم'),
  password: z.string().min(6, 'أدخل كلمة المرور'),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

export function LoginPage() {
  const { login, isLoggingIn } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { username: '', password: '' },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setAuthError(null);
    try {
      await login(values);
      toast.success('تم فتح الأطلس بنجاح — أهلاً بك');
      navigate('/');
    } catch (err: unknown) {
      const axiosMsg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      const msg = axiosMsg || (err instanceof Error ? err.message : 'اسم المستخدم أو كلمة المرور غير صحيحة');
      setAuthError(msg);
      setShakeKey((k) => k + 1);
      toast.error(msg);
    }
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#070d19] p-4">
      {/* Animated topographic coordinate grid */}
      <motion.div
        animate={{ backgroundPosition: ['0px 0px', '48px 48px'] }}
        transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, #334155 1px, transparent 1px), linear-gradient(to bottom, #334155 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Animated contour SVG arcs */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
        viewBox="0 0 1200 800"
        preserveAspectRatio="xMidYMid slice"
      >
        <motion.path
          d="M-100,240 C220,120 420,380 760,260 C1000,170 1120,300 1320,200"
          fill="none"
          stroke="#f59e0b"
          strokeWidth="1.2"
          strokeDasharray="6 6"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 3, ease: 'easeInOut' }}
        />
        <motion.path
          d="M-80,520 C260,360 480,640 820,470 C1040,360 1160,520 1340,440"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="1.1"
          strokeDasharray="4 8"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 3.5, delay: 0.4, ease: 'easeInOut' }}
        />
        <motion.circle
          cx="600"
          cy="400"
          r="260"
          fill="none"
          stroke="#475569"
          strokeWidth="0.9"
          strokeDasharray="3 10"
          animate={{ rotate: 360 }}
          transition={{ duration: 80, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '600px 400px' }}
        />
      </svg>

      {/* Ambient glow orbs */}
      <motion.div
        animate={{ scale: [1, 1.15, 1], opacity: [0.22, 0.34, 0.22] }}
        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -top-28 start-1/4 h-[420px] w-[420px] rounded-full bg-amber-500/25 blur-3xl"
      />
      <motion.div
        animate={{ scale: [1.1, 0.95, 1.1], opacity: [0.18, 0.3, 0.18] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -bottom-28 end-1/4 h-[420px] w-[420px] rounded-full bg-sky-500/25 blur-3xl"
      />

      {/* Login Card with smooth shake on error */}
      <motion.div
        key={shakeKey}
        initial={shakeKey > 0 ? { x: 0 } : { opacity: 0, y: 26, scale: 0.96 }}
        animate={shakeKey > 0 ? { x: [-10, 10, -7, 7, -3, 3, 0] } : { opacity: 1, y: 0, scale: 1 }}
        transition={shakeKey > 0 ? { duration: 0.42 } : { duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-[420px]"
      >
        <div className="overflow-hidden rounded-3xl border border-white/10 bg-slate-900/80 shadow-[0_30px_90px_rgba(0,0,0,0.65)] backdrop-blur-2xl">
          {/* Top Accent */}
          <div className="h-1 w-full bg-gradient-to-l from-amber-400 via-sky-400 to-violet-500" />

          {/* Header */}
          <div className="px-7 pb-5 pt-8 text-center">
            <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center">
              <motion.span
                animate={{ scale: [1, 1.28, 1], opacity: [0.55, 0, 0.55] }}
                transition={{ duration: 2.8, repeat: Infinity, ease: 'easeOut' }}
                className="absolute inset-0 rounded-2xl border border-amber-400/60"
              />
              <motion.div
                animate={{ rotate: [0, 360] }}
                transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
                className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 via-amber-500 to-orange-600 text-slate-950 shadow-xl shadow-amber-500/30"
              >
                <Compass className="h-9 w-9" />
              </motion.div>
            </div>

            <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[11px] font-bold text-amber-300">
              <span>خالد نظم المعلومات الجغرافية</span>
              <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950" dir="ltr">GIS</span>
            </div>

            <h1 className="bg-gradient-to-l from-white via-amber-100 to-sky-100 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent">
              أطلس سوريا وإدلب التفاعلي
            </h1>
            <p className="mt-1.5 text-xs text-slate-400">
              خرائط الأحداث والمسارات والمواقع — بوابة وصول محمية
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 px-7 pb-7 pt-2">
            <AnimatePresence mode="wait">
              {authError ? (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2.5 text-xs text-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{authError}</span>
                </motion.div>
              ) : null}
            </AnimatePresence>

            <div>
              <label htmlFor="login-username" className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-300">
                <User className="h-3.5 w-3.5 text-amber-400" />
                اسم المستخدم
              </label>
              <Input
                id="login-username"
                type="text"
                dir="ltr"
                autoComplete="username"
                placeholder="أدخل اسم المستخدم"
                className="h-11 rounded-xl border-white/10 bg-slate-950/75 text-white placeholder:text-slate-500 focus:border-amber-400 focus:ring-amber-400/25"
                {...register('username')}
              />
              {errors.username ? (
                <p className="mt-1 text-xs text-rose-400">{errors.username.message}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-300">
                <Lock className="h-3.5 w-3.5 text-amber-400" />
                كلمة المرور
              </label>
              <div className="relative">
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="current-password"
                  placeholder="••••••••••"
                  className="h-11 rounded-xl border-white/10 bg-slate-950/75 pe-11 text-white placeholder:text-slate-500 focus:border-amber-400 focus:ring-amber-400/25"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-amber-300 cursor-pointer"
                  aria-label="إظهار أو إخفاء كلمة المرور"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password ? (
                <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>
              ) : null}
            </div>

            <motion.div whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }}>
              <Button
                type="submit"
                size="lg"
                disabled={isLoggingIn}
                className="mt-1 h-12 w-full rounded-xl bg-gradient-to-l from-amber-400 via-amber-500 to-orange-500 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/25 transition-all hover:brightness-110"
              >
                {isLoggingIn ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    جاري التحقق وتأمين الجلسة...
                  </>
                ) : (
                  'فتح الخرائط التفاعلية'
                )}
              </Button>
            </motion.div>

            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-2 text-[10.5px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                HttpOnly Cookie مشفّرة
              </span>
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3 text-sky-500" />
                حماية ضد التخمين (5 محاولات / 10 د)
              </span>
            </div>
            <div className="border-t border-white/5 pt-3 text-center text-[10.5px] font-medium text-slate-500">
              © 2026 خالد نظم المعلومات الجغرافية (GIS)
            </div>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
