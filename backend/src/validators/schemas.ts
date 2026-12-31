import { z } from 'zod';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(25),
  search: z.string().trim().max(120).optional(),
  sortBy: z.string().trim().max(60).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const targetsQuerySchema = paginationQuerySchema.extend({
  status: z.string().trim().optional(),
  nationality: z.string().trim().optional(),
  role: z.string().trim().optional(),
  cell: z.string().trim().optional(),
  minLinks: z.coerce.number().int().min(0).optional(),
});

export const eventsQuerySchema = paginationQuerySchema.extend({
  type: z.string().trim().optional(),
  district: z.string().trim().optional(),
  accuracy: z.string().trim().optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const tracksQuerySchema = paginationQuerySchema.extend({
  mode: z.string().trim().optional(),
  lengthCategory: z.string().trim().optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  driverId: z.coerce.number().int().optional(),
});

export const loginSchema = z.object({
  username: z.string().trim().min(3, 'اسم المستخدم مطلوب').max(100).optional(),
  email: z.string().trim().email('البريد الإلكتروني غير صالح').optional(),
  password: z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل').max(120),
}).refine((data) => Boolean(data.username || data.email), {
  message: 'أدخل اسم المستخدم أو البريد الإلكتروني',
  path: ['username'],
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'الاسم مطلوب').max(80),
  email: z.string().trim().email('البريد الإلكتروني غير صالح'),
  password: z.string().min(8, 'كلمة المرور يجب أن تكون 8 أحرف على الأقل').max(100),
});

export const createTargetSchema = z.object({
  person_id: z.coerce.number().int().positive(),
  code: z.string().trim().min(1).max(120),
  full_name: z.string().trim().min(1).max(200).optional(),
  nationality: z.string().trim().max(80).nullable().optional(),
  governorate_residence: z.string().trim().max(80).nullable().optional(),
  district: z.string().trim().max(80).nullable().optional(),
  sub_district: z.string().trim().max(80).nullable().optional(),
  village: z.string().trim().max(120).nullable().optional(),
  role: z.string().trim().min(1).max(80).default('غير محدد'),
  target_status: z.string().trim().min(1).max(50).default('نشط'),
  affiliated_cell: z.string().trim().max(120).nullable().optional(),
  coordinate_accuracy: z.string().trim().max(60).nullable().optional(),
  longitude: z.coerce.number().min(-180).max(180),
  latitude: z.coerce.number().min(-90).max(90),
  last_activity_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  additional_notes: z.string().trim().max(1000).nullable().optional(),
});

export const updateTargetSchema = createTargetSchema.partial().omit({ person_id: true });

export const createEventSchema = z.object({
  event_id: z.coerce.number().int().positive(),
  event_type: z.enum(['لقاء', 'استلام', 'أخرى']).or(z.string().trim().min(1).max(60)),
  event_title: z.string().trim().min(2).max(240),
  event_label: z.string().trim().min(2).max(160).optional(),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'صيغة التاريخ يجب أن تكون YYYY-MM-DD'),
  governorate: z.string().trim().max(80).nullable().optional(),
  district: z.string().trim().max(80).nullable().optional(),
  sub_district: z.string().trim().max(80).nullable().optional(),
  village: z.string().trim().max(120).nullable().optional(),
  neighborhood: z.string().trim().max(120).nullable().optional(),
  location_accuracy: z.string().trim().max(60).nullable().optional(),
  linked_persons_count: z.coerce.number().int().min(0).default(0),
  participants_summary: z.string().trim().max(500).nullable().optional(),
  additional_notes: z.string().trim().max(1000).nullable().optional(),
  geom_lng: z.coerce.number().min(-180).max(180),
  geom_lat: z.coerce.number().min(-90).max(90),
});

export const updateEventSchema = createEventSchema.partial().omit({ event_id: true });

const lngLatCoordSchema = z.tuple([
  z.number().finite().min(-180).max(180),
  z.number().finite().min(-90).max(90),
]);

const trackGeometrySchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('LineString'),
    coordinates: z.array(lngLatCoordSchema).min(1),
  }),
  z.object({
    type: z.literal('MultiLineString'),
    coordinates: z.array(z.array(lngLatCoordSchema).min(1)).min(1),
  }),
]);

export const createTrackSchema = z.object({
  track_id: z.coerce.number().int().positive(),
  track_name: z.string().trim().min(2).max(240),
  driver_person_id: z.coerce.number().int().positive().nullable().optional(),
  driver_name: z.string().trim().max(120).nullable().optional(),
  starting_point: z.string().trim().max(160).nullable().optional(),
  arrival_point: z.string().trim().max(160).nullable().optional(),
  mode_transport: z.string().trim().max(60).default('سيارة'),
  calc_length_km: z.coerce.number().min(0).default(0),
  length_category: z.string().trim().max(60).optional(),
  track_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  geometry: trackGeometrySchema,
});

export const updateTrackSchema = createTrackSchema.partial().omit({ track_id: true });

export const mapGeoJsonQuerySchema = z.object({
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.string().trim().optional(),
  eventType: z.string().trim().optional(),
  cell: z.string().trim().optional(),
  mode: z.string().trim().optional(),
  includeContext: z.enum(['true', 'false']).default('true'),
  tolerance: z.coerce.number().min(0.0002).max(0.05).default(0.0022),
});
