import type { NextRequest, NextResponse } from 'next/server';
import { fail } from '@/helpers/response';

export async function readJsonBody(
  req: NextRequest,
): Promise<{ data: unknown; error: null } | { data: null; error: NextResponse }> {
  try {
    const text = await req.text();
    if (!text.trim()) {
      return { data: null, error: fail('جسم الطلب فارغ (JSON مطلوب)', 400) };
    }
    const data: unknown = JSON.parse(text);
    return { data, error: null };
  } catch {
    return { data: null, error: fail('صيغة JSON غير صالحة', 400) };
  }
}
