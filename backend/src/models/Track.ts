import mongoose, { Schema, type Model } from 'mongoose';

const trackSchema = new Schema(
  {
    track_id: { type: Number, required: true, unique: true, index: true },
    track_name: { type: String, default: null },
    driver_person_id: { type: Number, default: null, index: true },
    driver_name: { type: String, default: null, index: true },
    starting_point: { type: String, default: null },
    arrival_point: { type: String, default: null },
    mode_transport: { type: String, default: 'غير محدد', index: true },
    track_frequency: { type: String, default: null },
    calc_length_km: { type: Number, default: 0, index: true },
    length_category: { type: String, default: null, index: true },
    track_date: { type: String, required: true, index: true },
    track_month: { type: String, required: true, index: true },
    qa_flag: { type: String, default: null },
    geometry: {
      type: { type: String, enum: ['LineString', 'MultiLineString'], required: true },
      coordinates: { type: Schema.Types.Mixed, required: true },
    },
  },
  { timestamps: true },
);

trackSchema.index({ geometry: '2dsphere' });

export const TrackModel: Model<Record<string, unknown>> =
  mongoose.models.Track || mongoose.model('Track', trackSchema);
