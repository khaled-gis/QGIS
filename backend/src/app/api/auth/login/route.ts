import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { NextRequest } from 'next/server';
import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { attachSessionCookie, signSessionToken } from '@/helpers/auth';
import { fail, ok, safeServerError, validationError } from '@/helpers/response';
import { UserModel } from '@/models/User';
import { loginSchema } from '@/validators/schemas';

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error);

    const identifier = (parsed.data.username || parsed.data.email || '').trim();
    const password = parsed.data.password;

    if (getDataSource() === 'seed') {
      const envUser = (process.env.AUTH_USERNAME || process.env.SEED_ADMIN_EMAIL || '').trim();
      const envPass = process.env.AUTH_PASSWORD || process.env.SEED_ADMIN_PASSWORD || '';

      if (!envUser || !envPass) {
        return fail('بيانات الدخول غير مُعدّة في متغيرات البيئة (AUTH_USERNAME / AUTH_PASSWORD)', 503);
      }

      if (safeEqual(identifier, envUser) && safeEqual(password, envPass)) {
        const user = {
          id: 'atlas-admin-1',
          name: process.env.AUTH_DISPLAY_NAME || process.env.SEED_ADMIN_NAME || 'خالد — مدير الخرائط',
          email: envUser,
          role: 'admin' as const,
        };
        const token = await signSessionToken(user);
        const res = ok({ user }, 200, 'تم تسجيل الدخول بنجاح');
        attachSessionCookie(res, token);
        return res;
      }
      return fail('اسم المستخدم أو كلمة المرور غير صحيحة', 401);
    }

    await connectDB();
    const lower = identifier.toLowerCase();
    const doc = await UserModel.findOne({
      $or: [{ username: identifier }, { email: lower }],
    });
    if (!doc) return fail('اسم المستخدم أو كلمة المرور غير صحيحة', 401);

    const valid = await bcrypt.compare(password, doc.passwordHash);
    if (!valid) return fail('اسم المستخدم أو كلمة المرور غير صحيحة', 401);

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
