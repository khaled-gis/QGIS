import type { NextRequest } from 'next/server';
import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { requireAuth, requireRole } from '@/helpers/auth';
import { fail, ok, safeServerError, validationError } from '@/helpers/response';
import { readJsonBody } from '@/helpers/request';
import { TargetModel } from '@/models/Target';
import { getTargetDetail } from '@/services/gisService';
import { updateTargetSchema } from '@/validators/schemas';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(req);
    if (auth.error) return auth.error;

    const { id } = await context.params;
    const personId = Number(id);
    if (!Number.isInteger(personId) || personId <= 0) {
      return fail('معرّف الهدف غير صالح', 400);
    }

    const detail = await getTargetDetail(personId);
    if (!detail) return fail('الهدف غير موجود', 404);
    return ok(detail);
  } catch (err) {
    return safeServerError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireRole(req, ['admin', 'analyst']);
    if (auth.error) return auth.error;

    const { id } = await context.params;
    const personId = Number(id);
    if (!Number.isInteger(personId) || personId <= 0) {
      return fail('معرّف الهدف غير صالح', 400);
    }

    const parsedBody = await readJsonBody(req);
    if (parsedBody.error) return parsedBody.error;
    const parsed = updateTargetSchema.safeParse(parsedBody.data);
    if (!parsed.success) return validationError(parsed.error);

    if (getDataSource() === 'seed') {
      return fail('تعديل الهدف يتطلب ربط قاعدة بيانات MongoDB (MONGODB_URI)', 503);
    }

    const hasLng = parsed.data.longitude !== undefined;
    const hasLat = parsed.data.latitude !== undefined;
    if (hasLng !== hasLat) {
      return fail('يجب إرسال خط الطول وخط العرض معاً عند تعديل الإحداثيات', 400);
    }

    await connectDB();
    const updateDoc: Record<string, unknown> = { ...parsed.data };
    if (hasLng && hasLat) {
      updateDoc.geom_lng = parsed.data.longitude;
      updateDoc.geom_lat = parsed.data.latitude;
      updateDoc.location = { type: 'Point', coordinates: [parsed.data.longitude, parsed.data.latitude] };
    }
    const updated = await TargetModel.findOneAndUpdate(
      { person_id: personId },
      { $set: updateDoc },
      { new: true },
    ).lean();
    if (!updated) return fail('الهدف غير موجود', 404);
    return ok(updated, 200, 'تم تحديث الهدف بنجاح');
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
    const personId = Number(id);
    if (!Number.isInteger(personId) || personId <= 0) {
      return fail('معرّف الهدف غير صالح', 400);
    }
    if (getDataSource() === 'seed') {
      return fail('حذف الهدف يتطلب ربط قاعدة بيانات MongoDB (MONGODB_URI)', 503);
    }

    await connectDB();
    const deleted = await TargetModel.findOneAndDelete({ person_id: personId });
    if (!deleted) return fail('الهدف غير موجود', 404);
    return ok({ deleted: true, person_id: personId }, 200, 'تم حذف الهدف بنجاح');
  } catch (err) {
    return safeServerError(err);
  }
}
