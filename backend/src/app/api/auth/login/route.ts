import bcrypt from 'bcryptjs';
import type { NextRequest } from 'next/server';
import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { attachSessionCookie, signSessionToken } from '@/helpers/auth';
import { fail, ok, safeServerError, validationError } from '@/helpers/response';
import { UserModel } from '@/models/User';
import { loginSchema } from '@/validators/schemas';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error);

    const email = parsed.data.email.toLowerCase();
    const password = parsed.data.password;

    if (getDataSource() === 'seed') {
      const seedEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@qgis-pro.local').toLowerCase();
      const seedPass = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';
      if (email === seedEmail && password === seedPass) {
        const user = {
          id: 'seed-admin-1',
          name: process.env.SEED_ADMIN_NAME || 'مدير النظام',
          email: seedEmail,
          role: 'admin' as const,
        };
        const token = await signSessionToken(user);
        const res = ok({ user }, 200, 'تم تسجيل الدخول بنجاح (وضع البيانات الأولية)');
        attachSessionCookie(res, token);
        return res;
      }
      return fail('البريد الإلكتروني أو كلمة المرور غير صحيحة', 401);
    }

    await connectDB();
    const doc = await UserModel.findOne({ email });
    if (!doc) return fail('البريد الإلكتروني أو كلمة المرور غير صحيحة', 401);

    const valid = await bcrypt.compare(password, doc.passwordHash);
    if (!valid) return fail('البريد الإلكتروني أو كلمة المرور غير صحيحة', 401);

    const user = {
      id: doc._id.toString(),
      name: doc.name,
      email: doc.email,
      role: doc.role,
    };
    const token = await signSessionToken(user);
    const res = ok({ user }, 200, 'تم تسجيل الدخول بنجاح');
    attachSessionCookie(res, token);
    return res;
  } catch (err) {
    return safeServerError(err);
  }
}
