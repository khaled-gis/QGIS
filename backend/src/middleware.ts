import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAllowedOrigins } from '@/configs/env';

function buildHeaders(origin: string | null, isAuthPath: boolean): Headers {
  const headers = new Headers();
  const allowed = getAllowedOrigins();
  if (origin && allowed.includes(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  }
  headers.set('Access-Control-Allow-Credentials', 'true');
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  headers.set('Access-Control-Max-Age', '86400');

  // Hardened HTTP security headers
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  if (isAuthPath) {
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    headers.set('Pragma', 'no-cache');
  }
  return headers;
}

export function middleware(req: NextRequest) {
  if (!req.nextUrl.pathname.startsWith('/api')) {
    return NextResponse.next();
  }

  const origin = req.headers.get('origin');
  const isAuthPath = req.nextUrl.pathname.startsWith('/api/auth');
  const headers = buildHeaders(origin, isAuthPath);

  if (req.method === 'OPTIONS') {
    return new NextResponse(null, { status: 204, headers });
  }

  // CSRF Origin check: reject browser state-changing requests from disallowed origins
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) && origin) {
    const allowed = getAllowedOrigins();
    if (!allowed.includes(origin)) {
      return NextResponse.json(
        { success: false, error: 'مصدر الطلب (Origin) غير مصرّح به' },
        { status: 403, headers },
      );
    }
  }

  const res = NextResponse.next();
  headers.forEach((value, key) => {
    res.headers.set(key, value);
  });
  return res;
}

export const config = {
  matcher: '/api/:path*',
};
