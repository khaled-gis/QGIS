import fs from 'fs';
import path from 'path';
import type {
  CellZoneRecord,
  ContextCountryRecord,
  EventPersonLinkRecord,
  EventRecord,
  GovernorateRecord,
  TargetRecord,
  TrackPersonLinkRecord,
  TrackRecord,
} from '@/types/gis';

interface SeedCache {
  targets: TargetRecord[];
  events: EventRecord[];
  tracks: TrackRecord[];
  cellZones: CellZoneRecord[];
  eventLinks: EventPersonLinkRecord[];
  trackLinks: TrackPersonLinkRecord[];
  governorates: GovernorateRecord[];
  countries: ContextCountryRecord[];
}

const globalForSeed = globalThis as unknown as { __qgisSeedCache?: SeedCache };

function resolveSeedDir(): string {
  const candidates = [
    path.resolve(process.cwd(), '../seed_data'),
    path.resolve(process.cwd(), 'seed_data'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return candidates[0];
}

function readJson<T>(dir: string, file: string, fallback: T): T {
  const full = path.join(dir, file);
  if (!fs.existsSync(full)) return fallback;
  return JSON.parse(fs.readFileSync(full, 'utf-8')) as T;
}

export function loadSeedData(): SeedCache {
  if (globalForSeed.__qgisSeedCache) {
    return globalForSeed.__qgisSeedCache;
  }
  const dir = resolveSeedDir();
  const cache: SeedCache = {
    targets: readJson<TargetRecord[]>(dir, 'targets.json', []),
    events: readJson<EventRecord[]>(dir, 'events.json', []),
    tracks: readJson<TrackRecord[]>(dir, 'tracks.json', []),
    cellZones: readJson<CellZoneRecord[]>(dir, 'cell_zones.json', []),
    eventLinks: readJson<EventPersonLinkRecord[]>(dir, 'event_person_links.json', []),
    trackLinks: readJson<TrackPersonLinkRecord[]>(dir, 'track_person_links.json', []),
    governorates: readJson<GovernorateRecord[]>(dir, 'syria_governorates.json', []),
    countries: readJson<ContextCountryRecord[]>(dir, 'context_countries.json', []),
  };
  globalForSeed.__qgisSeedCache = cache;
  return cache;
}
