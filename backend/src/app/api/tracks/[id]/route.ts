import type { NextRequest } from 'next/server';
import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { requireRole } from '@/helpers/auth';
import { fail, ok, safeServerError, validationError } from '@/helpers/response';
import { readJsonBody } from '@/helpers/request';
import { TrackModel } from '@/models/Track';
import { updateTrackSchema } from '@/validators/schemas';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireRole(req, ['admin', 'analyst']);
    if (auth.error) return auth.error;

    const { id } = await context.params;
    const trackId = Number(id);
    if (!Number.isInteger(trackId) || trackId <= 0) return fail('معرّف المسار غير صالح', 400);

    const parsedBody = await readJsonBody(req);
    if (parsedBody.error) return parsedBody.error;
    const parsed = updateTrackSchema.safeParse(parsedBody.data);
    if (!parsed.success) return validationError(parsed.error);

    if (getDataSource() === 'seed') {
      return fail('تعديل المسارات يتطلب ربط قاعدة بيانات MongoDB (MONGODB_URI)', 503);
    }

    await connectDB();
    const updateDoc: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.track_date) updateDoc.track_month = parsed.data.track_date.slice(0, 7);
    const updated = await TrackModel.findOneAndUpdate(
      { track_id: trackId },
      { $set: updateDoc },
      { new: true },
    ).lean();
    if (!updated) return fail('المسار غير موجود', 404);
    return ok(updated, 200, 'تم تحديث المسار بنجاح');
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
    const trackId = Number(id);
    if (!Number.isInteger(trackId) || trackId <= 0) return fail('معرّف المسار غير صالح', 400);

    if (getDataSource() === 'seed') {
      return fail('حذف المسارات يتطلب ربط قاعدة بيانات MongoDB (MONGODB_URI)', 503);
    }

    await connectDB();
    const deleted = await TrackModel.findOneAndDelete({ track_id: trackId });
    if (!deleted) return fail('المسار غير موجود', 404);
    return ok({ deleted: true, track_id: trackId }, 200, 'تم حذف المسار بنجاح');
  } catch (err) {
    return safeServerError(err);
  }
}
