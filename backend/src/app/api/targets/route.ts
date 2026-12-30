import type { NextRequest } from 'next/server';
import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { requireAuth, requireRole } from '@/helpers/auth';
import { fail, ok, safeServerError, validationError } from '@/helpers/response';
import { readJsonBody } from '@/helpers/request';
import { TargetModel } from '@/models/Target';
import { listTargets } from '@/services/gisService';
import { createTargetSchema, targetsQuerySchema } from '@/validators/schemas';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.error) return auth.error;

    const raw = Object.fromEntries(req.nextUrl.searchParams.entries());
    const parsed = targetsQuerySchema.safeParse(raw);
    if (!parsed.success) return validationError(parsed.error);

    const data = await listTargets(parsed.data);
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
    const parsed = createTargetSchema.safeParse(parsedBody.data);
    if (!parsed.success) return validationError(parsed.error);

    if (getDataSource() === 'seed') {
      return fail('إضافة أو تعديل الأهداف يتطلب ربط قاعدة بيانات MongoDB (MONGODB_URI)', 503);
    }

    await connectDB();
    const exists = await TargetModel.findOne({ person_id: parsed.data.person_id });
    if (exists) return fail('معرّف الشخص person_id موجود مسبقاً', 409);

    const created = await TargetModel.create({
      ...parsed.data,
      full_name: parsed.data.full_name || parsed.data.code,
      geom_lng: parsed.data.longitude,
      geom_lat: parsed.data.latitude,
      actual_event_links: 0,
      actual_track_links: 0,
      actual_total_links: 0,
      activity_tier: 'غير مرتبط (0)',
      location: { type: 'Point', coordinates: [parsed.data.longitude, parsed.data.latitude] },
    });

    return ok(created, 201, 'تم إضافة الهدف بنجاح');
  } catch (err) {
    return safeServerError(err);
  }
}
