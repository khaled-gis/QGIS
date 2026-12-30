import mongoose, { Schema, type Model } from 'mongoose';

const pointSchema = new Schema(
  {
    type: { type: String, enum: ['Point'], required: true, default: 'Point' },
    coordinates: { type: [Number], required: true }, // [lng, lat]
  },
  { _id: false },
);

const targetSchema = new Schema(
  {
    person_id: { type: Number, required: true, unique: true, index: true },
    code: { type: String, required: true, trim: true, index: true },
    first_name: { type: String, default: null },
    father_name: { type: String, default: null },
    mother_name: { type: String, default: null },
    surname: { type: String, default: null },
    full_name: { type: String, required: true, trim: true },
    alias: { type: String, default: null },
    nationality: { type: String, default: null, index: true },
    date_birth: { type: String, default: null },
    original_governorate: { type: String, default: null },
    governorate_residence: { type: String, default: null },
    district: { type: String, default: null },
    sub_district: { type: String, default: null },
    village: { type: String, default: null },
    role: { type: String, default: 'غير محدد', index: true },
    target_status: { type: String, default: 'غير محدد', index: true },
    affiliated_cell: { type: String, default: null, index: true },
    threat_level: { type: Number, default: null },
    reported_total_links: { type: Number, default: null },
    actual_event_links: { type: Number, default: 0 },
    actual_track_links: { type: Number, default: 0 },
    actual_total_links: { type: Number, default: 0, index: true },
    activity_tier: { type: String, default: 'غير مرتبط (0)' },
    coordinate_accuracy: { type: String, default: null },
    coordinate_check: { type: String, default: null },
    longitude: { type: Number, required: true },
    latitude: { type: Number, required: true },
    last_activity_date: { type: String, default: null, index: true },
    linked_events_list: { type: String, default: null },
    linked_tracks_list: { type: String, default: null },
    additional_notes: { type: String, default: null },
    qa_flag: { type: String, default: null },
    geom_lng: { type: Number, required: true },
    geom_lat: { type: Number, required: true },
    location: { type: pointSchema, required: true },
  },
  { timestamps: true },
);

targetSchema.index({ location: '2dsphere' });

export const TargetModel: Model<Record<string, unknown>> =
  mongoose.models.Target || mongoose.model('Target', targetSchema);
