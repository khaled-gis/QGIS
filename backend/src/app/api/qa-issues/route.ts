import type { NextRequest } from 'next/server';
import { requireAuth } from '@/helpers/auth';
import { ok, safeServerError } from '@/helpers/response';
import { listQaIssues } from '@/services/gisService';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.error) return auth.error;
    const items = await listQaIssues();
    return ok({ items, total: items.length });
  } catch (err) {
    return safeServerError(err);
  }
}
