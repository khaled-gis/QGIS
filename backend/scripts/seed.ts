import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../src/configs/db';
import {
  CellZoneModel,
  ContextCountryModel,
  EventPersonLinkModel,
  GovernorateModel,
  TrackPersonLinkModel,
} from '../src/models/GISExtras';
import { EventModel } from '../src/models/Event';
import { TargetModel } from '../src/models/Target';
import { TrackModel } from '../src/models/Track';
import { UserModel } from '../src/models/User';

const SEED_DIR = path.resolve(__dirname, '../../seed_data');

function loadEnvLocal() {
  const envPath = path.resolve(__dirname, '../.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (!key || process.env[key] !== undefined) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else {
      const commentIdx = value.indexOf(' #');
      if (commentIdx >= 0) value = value.slice(0, commentIdx).trim();
    }
    process.env[key] = value;
  }
}

loadEnvLocal();

function readJson<T>(file: string): T {
  const full = path.join(SEED_DIR, file);
  return JSON.parse(fs.readFileSync(full, 'utf-8')) as T;
}

async function run() {
  if (!process.env.MONGODB_URI) {
    console.error('❌ MONGODB_URI is not set. Add it to backend/.env.local before running seed.');
    process.exit(1);
  }

  console.log('Connecting to MongoDB...');
  await connectDB();

  const targets = readJson<Array<Record<string, unknown>>>('targets.json');
  const events = readJson<Array<Record<string, unknown>>>('events.json');
  const tracks = readJson<Array<Record<string, unknown>>>('tracks.json');
  const cellZones = readJson<Array<Record<string, unknown>>>('cell_zones.json');
  const eventLinks = readJson<Array<Record<string, unknown>>>('event_person_links.json');
  const trackLinks = readJson<Array<Record<string, unknown>>>('track_person_links.json');
  const governorates = readJson<Array<Record<string, unknown>>>('syria_governorates.json');
  const countries = readJson<Array<Record<string, unknown>>>('context_countries.json');

  await Promise.all([
    TargetModel.deleteMany({}),
    EventModel.deleteMany({}),
    TrackModel.deleteMany({}),
    CellZoneModel.deleteMany({}),
    EventPersonLinkModel.deleteMany({}),
    TrackPersonLinkModel.deleteMany({}),
    GovernorateModel.deleteMany({}),
    ContextCountryModel.deleteMany({}),
  ]);

  await TargetModel.insertMany(
    targets.map((t) => ({
      ...t,
      location: { type: 'Point', coordinates: [Number(t.geom_lng ?? t.longitude), Number(t.geom_lat ?? t.latitude)] },
    })),
  );
  await EventModel.insertMany(
    events.map((e) => ({
      ...e,
      location: { type: 'Point', coordinates: [Number(e.geom_lng), Number(e.geom_lat)] },
    })),
  );
  const ensureValidLine = (line: unknown): unknown => {
    if (!Array.isArray(line) || line.length === 0) return line;
    const first = line[0] as number[];
    const hasDistinct = line.some(
      (pt) => Array.isArray(pt) && (pt[0] !== first[0] || pt[1] !== first[1]),
    );
    if (!hasDistinct) {
      // MongoDB 2dsphere collapses identical vertices; add ~9 cm offset so track keeps its metadata & qa_flag
      return [first, [Number(first[0]) + 0.000001, Number(first[1])]];
    }
    return line;
  };

  await TrackModel.insertMany(
    tracks.map((t) => {
      const geom = t.geometry as { type?: string; coordinates?: unknown } | undefined;
      if (geom?.type === 'MultiLineString' && Array.isArray(geom.coordinates)) {
        return { ...t, geometry: { ...geom, coordinates: geom.coordinates.map(ensureValidLine) } };
      }
      if (geom?.type === 'LineString' && Array.isArray(geom.coordinates)) {
        return { ...t, geometry: { ...geom, coordinates: ensureValidLine(geom.coordinates) } };
      }
      return t;
    }),
  );
  await CellZoneModel.insertMany(cellZones);
  await EventPersonLinkModel.insertMany(eventLinks);
  await TrackPersonLinkModel.insertMany(trackLinks);
  await GovernorateModel.insertMany(governorates);
  await ContextCountryModel.insertMany(countries);

  // Create default admin user if not exists
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@qgis-pro.local').toLowerCase();
  const existingAdmin = await UserModel.findOne({ email: adminEmail });
  if (!existingAdmin) {
    const hash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD || 'ChangeMeNow!123', 10);
    await UserModel.create({
      name: process.env.AUTH_DISPLAY_NAME || process.env.SEED_ADMIN_NAME || 'خالد — مدير الخرائط',
      username: process.env.AUTH_USERNAME || undefined,
      email: adminEmail,
      passwordHash: hash,
      role: 'admin',
    });
    console.log(`✅ Created default admin user: ${adminEmail}`);
  }

  console.log(
    `✅ Seeded MongoDB: ${targets.length} targets, ${events.length} events, ${tracks.length} tracks, ${cellZones.length} cellZones, ${eventLinks.length} eventLinks, ${trackLinks.length} trackLinks, ${governorates.length} governorates, ${countries.length} countries.`,
  );

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
