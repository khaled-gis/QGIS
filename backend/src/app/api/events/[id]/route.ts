import type { NextRequest } from 'next/server';
import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { requireRole } from '@/helpers/auth';
import { fail, ok, safeServerError, validationError } from '@/helpers/response';
import { readJsonBody } from '@/helpers/request';
import { EventModel } from '@/models/Event';
import { updateEventSchema } from '@/validators/schemas';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireRole(req, ['admin', 'analyst']);
    if (auth.error) return auth.error;

    const { id } = await context.params;
    const eventId = Number(id);
    if (!Number.isInteger(eventId) || eventId <= 0) return fail('معرّف الحدث غير صالح', 400);

    const parsedBody = await readJsonBody(req);
    if (parsedBody.error) return parsedBody.error;
    const parsed = updateEventSchema.safeParse(parsedBody.data);
    if (!parsed.success) return validationError(parsed.error);

    if (getDataSource() === 'seed') {
      return fail('تعديل الأحداث يتطلب ربط قاعدة بيانات MongoDB (MONGODB_URI)', 503);
    }

    const hasLng = parsed.data.geom_lng !== undefined;
    const hasLat = parsed.data.geom_lat !== undefined;
    if (hasLng !== hasLat) {
      return fail('يجب إرسال geom_lng و geom_lat معاً عند تعديل الإحداثيات', 400);
    }

    await connectDB();
    const updateDoc: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.event_date) updateDoc.event_month = parsed.data.event_date.slice(0, 7);
    if (hasLng && hasLat) {
      updateDoc.location = { type: 'Point', coordinates: [parsed.data.geom_lng, parsed.data.geom_lat] };
    }
    const updated = await EventModel.findOneAndUpdate(
      { event_id: eventId },
      { $set: updateDoc },
      { new: true },
    ).lean();
    if (!updated) return fail('الحدث غير موجود', 404);
    return ok(updated, 200, 'تم تحديث الحدث بنجاح');
  } catch (err) {
    return safeServerError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireRole(req, ['admin']);
    if (auth.error) return auth.error;

    const { id } = await context.params;
    const eventId = Number(id);
    if (!Number.isInteger(eventId) || eventId <= 0) return fail('معرّف الحدث غير صالح', 400);

    if (getDataSource() === 'seed') {
      return fail('حذف الأحداث يتطلب ربط قاعدة بيانات MongoDB (MONGODB_URI)', 503);
    }

    await connectDB();
    const deleted = await EventModel.findOneAndDelete({ event_id: eventId });
    if (!deleted) return fail('الحدث غير موجود', 404);
    return ok({ deleted: true, event_id: eventId }, 200, 'تم حذف الحدث بنجاح');
  } catch (err) {
    return safeServerError(err);
  }
}
