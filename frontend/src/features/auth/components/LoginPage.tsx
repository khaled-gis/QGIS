import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Compass, Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { motion } from 'motion/react';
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

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    try {
      await login(values);
      toast.success('تم فتح الخرائط بنجاح — مرحباً بك');
      navigate('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'اسم المستخدم أو كلمة المرور غير صحيحة';
      toast.error(msg);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 p-4">
      {/* Subtle topographic grid backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, #334155 1px, transparent 1px), linear-gradient(to bottom, #334155 1px, transparent 1px)',
          backgroundSize: '42px 42px',
        }}
      />
      <div className="pointer-events-none absolute -top-32 start-1/4 h-96 w-96 rounded-full bg-amber-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 end-1/4 h-96 w-96 rounded-full bg-sky-500/20 blur-3xl" />

      <motion.div
        initial={{ opacity: 0, y: 22, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="overflow-hidden rounded-3xl border border-slate-700/80 bg-slate-900/90 shadow-2xl backdrop-blur-xl">
          {/* Header */}
          <div className="border-b border-slate-800 bg-gradient-to-b from-slate-800/80 to-transparent px-7 pb-6 pt-8 text-center">
            <motion.div
              initial={{ rotate: -15, scale: 0.9 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ duration: 0.5 }}
              className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow-lg shadow-amber-500/25"
            >
              <Compass className="h-8 w-8" />
            </motion.div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              أطلس سوريا وإدلب التفاعلي
            </h1>
            <p className="mt-1.5 text-xs text-slate-400">
              خرائط الأحداث والمسارات والمواقع — وصول محمي بكلمة مرور
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 px-7 py-6">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-300">
                <User className="h-3.5 w-3.5 text-amber-400" />
                اسم المستخدم
              </label>
              <Input
                type="text"
                dir="ltr"
                autoComplete="username"
                placeholder="أدخل اسم المستخدم"
                className="h-11 rounded-xl border-slate-700 bg-slate-950/80 text-white placeholder:text-slate-500 focus:border-amber-400"
                {...register('username')}
              />
              {errors.username ? (
                <p className="mt-1 text-xs text-rose-400">{errors.username.message}</p>
              ) : null}
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-300">
                <Lock className="h-3.5 w-3.5 text-amber-400" />
                كلمة المرور
              </label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="current-password"
                  placeholder="••••••••••"
                  className="h-11 rounded-xl border-slate-700 bg-slate-950/80 pe-11 text-white placeholder:text-slate-500 focus:border-amber-400"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="إظهار أو إخفاء كلمة المرور"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password ? (
                <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>
              ) : null}
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={isLoggingIn}
              className="mt-2 h-11 w-full rounded-xl bg-gradient-to-l from-amber-400 to-amber-500 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 hover:from-amber-300 hover:to-amber-400"
            >
              {isLoggingIn ? 'جاري التحقق...' : 'دخول إلى الخرائط'}
            </Button>

            <div className="flex items-center justify-center gap-1.5 pt-2 text-[11px] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              <span>جلسة مشفّرة ومحميّة عبر HttpOnly Cookie</span>
            </div>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
