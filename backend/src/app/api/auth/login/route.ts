import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { NextRequest } from 'next/server';
import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { attachSessionCookie, signSessionToken } from '@/helpers/auth';
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  MAX_IP_ATTEMPTS,
  recordFailedLogin,
} from '@/helpers/rateLimit';
import { fail, ok, safeServerError, validationError } from '@/helpers/response';
import { readJsonBody } from '@/helpers/request';
import { UserModel } from '@/models/User';
import { loginSchema } from '@/validators/schemas';

/**
 * Constant-time SHA-256 digest comparison so neither content nor length leaks via timing.
 */
function safeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf-8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf-8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  const realIp = req.headers.get('x-real-ip')?.trim();
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return vercelIp || realIp || forwarded || 'local';
}

export async function POST(req: NextRequest) {
  try {
    const parsedBody = await readJsonBody(req);
    if (parsedBody.error) return parsedBody.error;
    const parsed = loginSchema.safeParse(parsedBody.data);
    if (!parsed.success) return validationError(parsed.error);

    const identifier = (parsed.data.username || parsed.data.email || '').trim();
    const password = parsed.data.password;
    const ip = getClientIp(req);
    const ipKey = `ip::${ip}`;
    const rateKey = `${ip}::${identifier.toLowerCase()}`;

    const ipLimit = checkLoginRateLimit(ipKey, MAX_IP_ATTEMPTS);
    const userLimit = checkLoginRateLimit(rateKey);
    const blocked = !ipLimit.allowed ? ipLimit : !userLimit.allowed ? userLimit : null;
    if (blocked) {
      const res = fail(
        `تم تجاوز عدد محاولات الدخول المسموح بها. أعد المحاولة بعد ${blocked.retryAfterSeconds} ثانية`,
        429,
        { retryAfterSeconds: blocked.retryAfterSeconds },
      );
      res.headers.set('Retry-After', String(blocked.retryAfterSeconds));
      return res;
    }

    if (getDataSource() === 'seed') {
      const envUser = (process.env.AUTH_USERNAME || process.env.SEED_ADMIN_EMAIL || '').trim();
      const envPass = process.env.AUTH_PASSWORD || process.env.SEED_ADMIN_PASSWORD || '';

      if (!envUser || !envPass) {
        return fail('بيانات الدخول غير مُعدّة في متغيرات البيئة (AUTH_USERNAME / AUTH_PASSWORD)', 503);
      }

      if (safeEqual(identifier, envUser) && safeEqual(password, envPass)) {
        clearLoginRateLimit(rateKey);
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

      recordFailedLogin(rateKey);
      recordFailedLogin(ipKey);
      return fail('اسم المستخدم أو كلمة المرور غير صحيحة', 401);
    }

    await connectDB();
    const lower = identifier.toLowerCase();
    const doc = await UserModel.findOne({
      $or: [{ username: identifier }, { email: lower }],
    });
    if (!doc) {
      recordFailedLogin(rateKey);
      recordFailedLogin(ipKey);
      return fail('اسم المستخدم أو كلمة المرور غير صحيحة', 401);
    }

    const valid = await bcrypt.compare(password, doc.passwordHash);
    if (!valid) {
      recordFailedLogin(rateKey);
      recordFailedLogin(ipKey);
      return fail('اسم المستخدم أو كلمة المرور غير صحيحة', 401);
    }

    clearLoginRateLimit(rateKey);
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
