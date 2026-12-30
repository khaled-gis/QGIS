import mongoose, { Schema, type Model } from 'mongoose';

const cellZoneSchema = new Schema(
  {
    cell_name: { type: String, required: true, unique: true, index: true },
    member_count: { type: Number, default: 0 },
    active_count: { type: Number, default: 0 },
    total_links: { type: Number, default: 0 },
    area_km2: { type: Number, default: 0 },
    zone_label: { type: String, required: true },
    geometry: {
      type: { type: String, enum: ['Polygon', 'MultiPolygon'], required: true },
      coordinates: { type: Schema.Types.Mixed, required: true },
    },
  },
  { timestamps: true },
);

const eventPersonLinkSchema = new Schema(
  {
    link_id: { type: Number, required: true, unique: true, index: true },
    event_id: { type: Number, required: true, index: true },
    person_id: { type: Number, default: null, index: true },
    person_role: { type: String, default: null },
    behavior_notes: { type: String, default: null },
    target_code_raw: { type: String, default: null },
    arrival_time: { type: Number, default: null },
    departure_time: { type: Number, default: null },
    qa_flag: { type: String, default: null },
  },
  { timestamps: false },
);

const trackPersonLinkSchema = new Schema(
  {
    link_id: { type: Number, required: true, unique: true, index: true },
    track_id: { type: Number, required: true, index: true },
    person_id: { type: Number, default: null, index: true },
    person_role: { type: String, default: null },
    notes: { type: String, default: null },
    target_code_raw: { type: String, default: null },
    qa_flag: { type: String, default: null },
  },
  { timestamps: false },
);

const governorateSchema = new Schema(
  {
    name_en: { type: String, required: true, unique: true },
    name_ar: { type: String, required: true },
    geometry: {
      type: { type: String, enum: ['Polygon', 'MultiPolygon'], required: true },
      coordinates: { type: Schema.Types.Mixed, required: true },
    },
  },
  { timestamps: false },
);

const contextCountrySchema = new Schema(
  {
    iso_a3: { type: String, required: true, unique: true },
    name_en: { type: String, required: true },
    name_ar: { type: String, required: true },
    is_syria: { type: Number, default: 0 },
    geometry: {
      type: { type: String, enum: ['Polygon', 'MultiPolygon'], required: true },
      coordinates: { type: Schema.Types.Mixed, required: true },
    },
  },
  { timestamps: false },
);

export const CellZoneModel: Model<Record<string, unknown>> =
  mongoose.models.CellZone || mongoose.model('CellZone', cellZoneSchema);
export const EventPersonLinkModel: Model<Record<string, unknown>> =
  mongoose.models.EventPersonLink || mongoose.model('EventPersonLink', eventPersonLinkSchema);
export const TrackPersonLinkModel: Model<Record<string, unknown>> =
  mongoose.models.TrackPersonLink || mongoose.model('TrackPersonLink', trackPersonLinkSchema);
export const GovernorateModel: Model<Record<string, unknown>> =
  mongoose.models.Governorate || mongoose.model('Governorate', governorateSchema);
export const ContextCountryModel: Model<Record<string, unknown>> =
  mongoose.models.ContextCountry || mongoose.model('ContextCountry', contextCountrySchema);
