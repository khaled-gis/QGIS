import type { NextRequest } from 'next/server';
import { requireAuth } from '@/helpers/auth';
import { ok, safeServerError, validationError } from '@/helpers/response';
import { getMapGeoJson } from '@/services/gisService';
import { mapGeoJsonQuerySchema } from '@/validators/schemas';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.error) return auth.error;

    const raw = Object.fromEntries(req.nextUrl.searchParams.entries());
    const parsed = mapGeoJsonQuerySchema.safeParse(raw);
    if (!parsed.success) return validationError(parsed.error);

    const data = await getMapGeoJson({
      ...parsed.data,
      includeContext: parsed.data.includeContext !== 'false',
    });
    return ok(data);
  } catch (err) {
    return safeServerError(err);
  }
}
