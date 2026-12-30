import { zodResolver } from '@hookform/resolvers/zod';
import { Activity, Lock, Mail } from 'lucide-react';
import { motion } from 'motion/react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { Button, Card, Input } from '@/components/ui/primitives';

const loginFormSchema = z.object({
  email: z.string().email('أدخل بريداً إلكترونياً صحيحاً'),
  password: z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل'),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

export function LoginPage() {
  const { login, isLoggingIn } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: 'admin@qgis-pro.local',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    try {
      await login(values);
      toast.success('مرحباً بك في منصة QGIS PRO');
      navigate('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشل تسجيل الدخول';
      toast.error(msg);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 via-amber-50/30 to-slate-200 p-4 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="w-full max-w-md"
      >
        <Card className="overflow-hidden border-slate-300 shadow-xl dark:border-slate-700">
          <div className="bg-slate-900 px-6 py-7 text-center text-white dark:bg-slate-950">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500 text-slate-950 shadow-lg">
              <Activity className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-extrabold">منصة QGIS PRO</h1>
            <p className="mt-1 text-xs text-slate-300">
              بوابة تحليل الأهداف والأحداث والمسارات — جلسة آمنة عبر HttpOnly Cookie
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 p-6">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Mail className="h-3.5 w-3.5" />
                البريد الإلكتروني
              </label>
              <Input type="email" dir="ltr" {...register('email')} placeholder="admin@qgis-pro.local" />
              {errors.email ? (
                <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
              ) : null}
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Lock className="h-3.5 w-3.5" />
                كلمة المرور
              </label>
              <Input type="password" dir="ltr" {...register('password')} placeholder="••••••••" />
              {errors.password ? (
                <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
              ) : null}
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={isLoggingIn}>
              {isLoggingIn ? 'جاري التحقق...' : 'تسجيل الدخول'}
            </Button>

            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <strong>ملاحظة الإعداد المحلي (قبل ربط MongoDB):</strong> يمكنك استخدام حساب{' '}
              <code dir="ltr">SEED_ADMIN_EMAIL</code> / <code dir="ltr">SEED_ADMIN_PASSWORD</code>{' '}
              المضبوط في <code dir="ltr">backend/.env.local</code> (الافتراضي محلياً:{' '}
              <code dir="ltr">admin@qgis-pro.local</code> / <code dir="ltr">Admin@12345</code>).
            </div>
          </form>
        </Card>
      </motion.div>
    </div>
  );
}
