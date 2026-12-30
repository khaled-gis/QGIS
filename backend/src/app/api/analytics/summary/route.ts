import type { NextRequest } from 'next/server';
import { requireAuth } from '@/helpers/auth';
import { ok, safeServerError } from '@/helpers/response';
import { getAnalyticsSummary } from '@/services/gisService';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.error) return auth.error;
    const summary = await getAnalyticsSummary();
    return ok(summary);
  } catch (err) {
    return safeServerError(err);
  }
}
