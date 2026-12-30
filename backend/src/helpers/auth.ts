import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import type { NextRequest, NextResponse } from 'next/server';
import { getJwtSecret } from '@/configs/env';
import { fail } from '@/helpers/response';
import type { AuthUser, UserRole } from '@/types/api';

export const SESSION_COOKIE_NAME = 'qgis_pro_session';
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload extends AuthUser {
  sub: string;
}

export async function signSessionToken(user: AuthUser): Promise<string> {
  return new SignJWT({
    name: user.name,
    email: user.email,
    role: user.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${TOKEN_TTL_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<AuthUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || typeof payload.email !== 'string' || typeof payload.role !== 'string') {
      return null;
    }
    const role = payload.role as UserRole;
    if (!['admin', 'analyst', 'user'].includes(role)) {
      return null;
    }
    return {
      id: payload.sub,
      name: typeof payload.name === 'string' ? payload.name : payload.email,
      email: payload.email,
      role,
    };
  } catch {
    return null;
  }
}

export function attachSessionCookie(res: NextResponse, token: string): void {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: TOKEN_TTL_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: 0,
  });
}

export async function getSessionUser(req?: NextRequest): Promise<AuthUser | null> {
  let token: string | undefined;
  if (req) {
    token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  } else {
    const store = await cookies();
    token = store.get(SESSION_COOKIE_NAME)?.value;
  }
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireAuth(
  req: NextRequest,
): Promise<{ user: AuthUser; error: null } | { user: null; error: NextResponse }> {
  const user = await getSessionUser(req);
  if (!user) {
    return { user: null, error: fail('يجب تسجيل الدخول للوصول إلى هذا المورد', 401) };
  }
  return { user, error: null };
}

export async function requireRole(
  req: NextRequest,
  allowedRoles: UserRole[],
): Promise<{ user: AuthUser; error: null } | { user: null; error: NextResponse }> {
  const auth = await requireAuth(req);
  if (auth.error) return auth;
  if (!allowedRoles.includes(auth.user.role)) {
    return { user: null, error: fail('ليس لديك صلاحية تنفيذ هذا الإجراء', 403) };
  }
  return auth;
}
