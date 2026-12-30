import type { NextRequest } from 'next/server';
import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { requireAuth, requireRole } from '@/helpers/auth';
import { fail, ok, safeServerError, validationError } from '@/helpers/response';
import { readJsonBody } from '@/helpers/request';
import { EventModel } from '@/models/Event';
import { listEvents } from '@/services/gisService';
import { createEventSchema, eventsQuerySchema } from '@/validators/schemas';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.error) return auth.error;

    const raw = Object.fromEntries(req.nextUrl.searchParams.entries());
    const parsed = eventsQuerySchema.safeParse(raw);
    if (!parsed.success) return validationError(parsed.error);

    const data = await listEvents(parsed.data);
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
    const parsed = createEventSchema.safeParse(parsedBody.data);
    if (!parsed.success) return validationError(parsed.error);

    if (getDataSource() === 'seed') {
      return fail('إضافة الأحداث يتطلب ربط قاعدة بيانات MongoDB (MONGODB_URI)', 503);
    }

    await connectDB();
    const created = await EventModel.create({
      ...parsed.data,
      event_label: parsed.data.event_label || parsed.data.event_title,
      event_month: parsed.data.event_date.slice(0, 7),
      location: { type: 'Point', coordinates: [parsed.data.geom_lng, parsed.data.geom_lat] },
    });
    return ok(created, 201, 'تم إضافة الحدث بنجاح');
  } catch (err) {
    return safeServerError(err);
  }
}
