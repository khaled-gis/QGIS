import mongoose, { Schema, type Model } from 'mongoose';

const pointSchema = new Schema(
  {
    type: { type: String, enum: ['Point'], required: true, default: 'Point' },
    coordinates: { type: [Number], required: true },
  },
  { _id: false },
);

const eventSchema = new Schema(
  {
    fid: { type: Number, index: true },
    event_id: { type: Number, required: true, index: true },
    event_type: { type: String, required: true, index: true },
    event_title: { type: String, required: true },
    event_label: { type: String, required: true },
    governorate: { type: String, default: null },
    district: { type: String, default: null, index: true },
    sub_district: { type: String, default: null },
    village: { type: String, default: null },
    neighborhood: { type: String, default: null },
    location_accuracy: { type: String, default: null, index: true },
    event_date: { type: String, required: true, index: true },
    event_month: { type: String, required: true, index: true },
    linked_persons_count: { type: Number, default: 0 },
    participants_summary: { type: String, default: null },
    additional_notes: { type: String, default: null },
    qa_flag: { type: String, default: null },
    geom_lng: { type: Number, required: true },
    geom_lat: { type: Number, required: true },
    location: { type: pointSchema, required: true },
  },
  { timestamps: true },
);

eventSchema.index({ location: '2dsphere' });

export const EventModel: Model<Record<string, unknown>> =
  mongoose.models.Event || mongoose.model('Event', eventSchema);
