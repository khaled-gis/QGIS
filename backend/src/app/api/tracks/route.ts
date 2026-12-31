import type { NextRequest } from 'next/server';
import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { requireAuth, requireRole } from '@/helpers/auth';
import { sanitizeTrackGeometry } from '@/helpers/geometry';
import { fail, ok, safeServerError, validationError } from '@/helpers/response';
import type { GeoJsonLineString, GeoJsonMultiLineString } from '@/types/gis';
import { readJsonBody } from '@/helpers/request';
import { TrackModel } from '@/models/Track';
import { listTracks } from '@/services/gisService';
import { createTrackSchema, tracksQuerySchema } from '@/validators/schemas';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.error) return auth.error;

    const raw = Object.fromEntries(req.nextUrl.searchParams.entries());
    const parsed = tracksQuerySchema.safeParse(raw);
    if (!parsed.success) return validationError(parsed.error);

    const data = await listTracks(parsed.data);
    return ok(data);
  } catch (err) {
    return safeServerError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRole(req, ['admin', 'analyst']);
    if (auth.error) return auth.error;

    const parsedBody = await readJsonBody(req);
    if (parsedBody.error) return parsedBody.error;
    const parsed = createTrackSchema.safeParse(parsedBody.data);
    if (!parsed.success) return validationError(parsed.error);

    if (getDataSource() === 'seed') {
      return fail('إضافة المسارات يتطلب ربط قاعدة بيانات MongoDB (MONGODB_URI)', 503);
    }

    await connectDB();
    const exists = await TrackModel.findOne({ track_id: parsed.data.track_id });
    if (exists) return fail('معرّف المسار track_id موجود مسبقاً', 409);

    const created = await TrackModel.create({
      ...parsed.data,
      geometry: sanitizeTrackGeometry(
        parsed.data.geometry as GeoJsonLineString | GeoJsonMultiLineString,
      ),
      track_month: parsed.data.track_date.slice(0, 7),
    });
    return ok(created, 201, 'تم إضافة المسار بنجاح');
  } catch (err) {
    return safeServerError(err);
  }
}
