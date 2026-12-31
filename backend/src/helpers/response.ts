import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';
import type { ApiError, ApiSuccess } from '@/types/api';

export function ok<T>(data: T, status = 200, message?: string) {
  const body: ApiSuccess<T> = message ? { success: true, data, message } : { success: true, data };
  return NextResponse.json(body, { status });
}

export function fail(error: string, status = 500, details?: unknown) {
  const body: ApiError =
    details !== undefined ? { success: false, error, details } : { success: false, error };
  return NextResponse.json(body, { status });
}

export function validationError(zodError: ZodError) {
  return fail('بيانات الإدخال غير صالحة', 400, zodError.flatten().fieldErrors);
}

export function safeServerError(err: unknown, fallback = 'حدث خطأ غير متوقع في الخادم') {
  const code = (err as { code?: number } | null)?.code;
  if (code === 11000) {
    return fail('هذا السجل موجود مسبقاً (تعارض في المعرّف الفريد)', 409);
  }
  if (process.env.NODE_ENV !== 'production') {
    console.error('[API ERROR]', err);
  } else {
    console.error('[API ERROR]', err instanceof Error ? err.message : 'Unknown error');
  }
  return fail(fallback, 500);
}
