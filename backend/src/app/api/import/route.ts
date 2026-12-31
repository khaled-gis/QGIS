import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { requireRole } from '@/helpers/auth';
import { sanitizeTrackGeometry } from '@/helpers/geometry';
import { fail, ok, safeServerError, validationError } from '@/helpers/response';
import type { GeoJsonLineString, GeoJsonMultiLineString } from '@/types/gis';
import { readJsonBody } from '@/helpers/request';
import { EventModel } from '@/models/Event';
import { TargetModel } from '@/models/Target';
import { TrackModel } from '@/models/Track';
import {
  createEventSchema,
  createTargetSchema,
  createTrackSchema,
} from '@/validators/schemas';

const bulkImportSchema = z.object({
  entity: z.enum(['targets', 'events', 'tracks']),
  dryRun: z.boolean().default(true),
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(500),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRole(req, ['admin', 'analyst']);
    if (auth.error) return auth.error;

    const parsedBody = await readJsonBody(req);
    if (parsedBody.error) return parsedBody.error;
    const parsed = bulkImportSchema.safeParse(parsedBody.data);
    if (!parsed.success) return validationError(parsed.error);

    const { entity, dryRun, rows } = parsed.data;
    const validRows: Array<Record<string, unknown>> = [];
    const invalidRows: Array<{ index: number; errors: Record<string, string[] | undefined> }> = [];

    const schema =
      entity === 'targets'
        ? createTargetSchema
        : entity === 'events'
          ? createEventSchema
          : createTrackSchema;

    rows.forEach((row, idx) => {
      const check = schema.safeParse(row);
      if (check.success) {
        validRows.push(check.data as Record<string, unknown>);
      } else {
        invalidRows.push({
          index: idx + 1,
          errors: check.error.flatten().fieldErrors,
        });
      }
    });

    const source = getDataSource();
    if (dryRun) {
      return ok({
        mode: 'preview',
        dataSource: source,
        entity,
        received: rows.length,
        validCount: validRows.length,
        invalidCount: invalidRows.length,
        invalidRows: invalidRows.slice(0, 25),
        sampleValid: validRows.slice(0, 5),
      });
    }

    if (source !== 'mongodb') {
      return fail(
        'تم التحقق من صحة البيانات بنجاح، لكن الحفظ الدائم يتطلب ربط قاعدة بيانات MongoDB (MONGODB_URI)',
        503,
        { validCount: validRows.length, invalidCount: invalidRows.length },
      );
    }

    if (validRows.length === 0) {
      return fail('لا توجد صفوف صالحة للاستيراد', 400, { invalidRows: invalidRows.slice(0, 25) });
    }

    await connectDB();
    let upserted = 0;

    if (entity === 'targets') {
      const ops = validRows.map((d) => ({
        updateOne: {
          filter: { person_id: d.person_id },
          update: {
            $set: {
              ...d,
              full_name: d.full_name || d.code,
              geom_lng: d.longitude,
              geom_lat: d.latitude,
              location: { type: 'Point', coordinates: [d.longitude, d.latitude] },
            },
            $setOnInsert: {
              actual_event_links: 0,
              actual_track_links: 0,
              actual_total_links: 0,
              activity_tier: 'غير مرتبط (0)',
            },
          },
          upsert: true,
        },
      }));
      const res = await TargetModel.bulkWrite(ops);
      upserted = res.upsertedCount + res.modifiedCount;
    } else if (entity === 'events') {
      const ops = validRows.map((d) => ({
        updateOne: {
          filter: { event_id: d.event_id, event_date: d.event_date },
          update: {
            $set: {
              ...d,
              event_label: d.event_label || d.event_title,
              event_month: String(d.event_date).slice(0, 7),
              location: { type: 'Point', coordinates: [d.geom_lng, d.geom_lat] },
            },
          },
          upsert: true,
        },
      }));
      const res = await EventModel.bulkWrite(ops);
      upserted = res.upsertedCount + res.modifiedCount;
    } else {
      const ops = validRows.map((d) => ({
        updateOne: {
          filter: { track_id: d.track_id },
          update: {
            $set: {
              ...d,
              geometry: sanitizeTrackGeometry(
                d.geometry as GeoJsonLineString | GeoJsonMultiLineString,
              ),
              track_month: String(d.track_date).slice(0, 7),
            },
          },
          upsert: true,
        },
      }));
      const res = await TrackModel.bulkWrite(ops);
      upserted = res.upsertedCount + res.modifiedCount;
    }

    return ok(
      {
        mode: 'committed',
        entity,
        received: rows.length,
        validCount: validRows.length,
        invalidCount: invalidRows.length,
        upserted,
      },
      200,
      `تمت مزامنة ${upserted} سجل بنجاح`,
    );
  } catch (err) {
    return safeServerError(err);
  }
}
