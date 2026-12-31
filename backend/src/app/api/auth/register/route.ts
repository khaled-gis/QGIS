import bcrypt from 'bcryptjs';
import type { NextRequest } from 'next/server';
import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { attachSessionCookie, requireRole, signSessionToken } from '@/helpers/auth';
import { fail, ok, safeServerError, validationError } from '@/helpers/response';
import { readJsonBody } from '@/helpers/request';
import { UserModel } from '@/models/User';
import { registerSchema } from '@/validators/schemas';

export async function POST(req: NextRequest) {
  try {
    // Security: public registration is closed by default so the platform stays locked.
    // Only an authenticated admin can create new accounts unless ALLOW_PUBLIC_REGISTRATION=true.
    const publicAllowed = process.env.ALLOW_PUBLIC_REGISTRATION === 'true';
    let isAdminCaller = false;
    if (!publicAllowed) {
      const auth = await requireRole(req, ['admin']);
      if (auth.error) return auth.error;
      isAdminCaller = true;
    }

    const parsedBody = await readJsonBody(req);
    if (parsedBody.error) return parsedBody.error;
    const parsed = registerSchema.safeParse(parsedBody.data);
    if (!parsed.success) return validationError(parsed.error);

    if (getDataSource() === 'seed') {
      return fail('تسجيل حسابات جديدة يتطلب ربط قاعدة بيانات MongoDB (MONGODB_URI)', 503);
    }

    await connectDB();
    const email = parsed.data.email.toLowerCase();
    const exists = await UserModel.findOne({ email });
    if (exists) {
      return fail('البريد الإلكتروني مسجل مسبقاً', 409);
    }

    const totalUsers = await UserModel.countDocuments();
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const created = await UserModel.create({
      name: parsed.data.name,
      email,
      passwordHash,
      role: totalUsers === 0 ? 'admin' : 'user',
    });

    const user = {
      id: created._id.toString(),
      name: created.name,
      email: created.email,
      role: created.role,
    };

    const res = ok({ user }, 201, 'تم إنشاء الحساب بنجاح');
    // Don't overwrite the admin's own session cookie when provisioning another user
    if (!isAdminCaller) {
      const token = await signSessionToken(user);
      attachSessionCookie(res, token);
    }
    return res;
  } catch (err) {
    return safeServerError(err);
  }
}
