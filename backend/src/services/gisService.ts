import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { simplifyTrackGeometry } from '@/helpers/geometry';
import { paginateArray } from '@/helpers/pagination';
import {
  CellZoneModel,
  ContextCountryModel,
  EventPersonLinkModel,
  GovernorateModel,
  TrackPersonLinkModel,
} from '@/models/GISExtras';
import { EventModel } from '@/models/Event';
import { TargetModel } from '@/models/Target';
import { TrackModel } from '@/models/Track';
import { loadSeedData } from '@/services/seedStore';
import type { PaginatedResult } from '@/types/api';
import type {
  AnalyticsSummary,
  CellSummary,
  CellZoneRecord,
  ContextCountryRecord,
  EventPersonLinkRecord,
  EventRecord,
  GovernorateRecord,
  MapGeoJsonPayload,
  QaIssueRecord,
  TargetDetailPayload,
  TargetRecord,
  TrackPersonLinkRecord,
  TrackRecord,
} from '@/types/gis';

function stripId<T extends Record<string, unknown>>(doc: T): Omit<T, '_id' | '__v' | 'location'> {
  const rest = { ...doc };
  delete (rest as Record<string, unknown>)._id;
  delete (rest as Record<string, unknown>).__v;
  delete (rest as Record<string, unknown>).location;
  return rest;
}

function includesText(haystack: unknown, needle: string): boolean {
  if (!haystack) return false;
  return String(haystack).toLowerCase().includes(needle.toLowerCase());
}

function countBy(values: Array<string | null | undefined>): Array<{ name: string; value: number }> {
  const map = new Map<string, number>();
  for (const raw of values) {
    const k = raw && raw.trim() ? raw.trim() : 'غير محدد';
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

async function fetchAllCollections() {
  const source = getDataSource();
  if (source === 'mongodb') {
    await connectDB();
    const [targets, events, tracks, cellZones, eventLinks, trackLinks, governorates, countries] =
      await Promise.all([
        TargetModel.find({}).lean(),
        EventModel.find({}).lean(),
        TrackModel.find({}).lean(),
        CellZoneModel.find({}).lean(),
        EventPersonLinkModel.find({}).lean(),
        TrackPersonLinkModel.find({}).lean(),
        GovernorateModel.find({}).lean(),
        ContextCountryModel.find({}).lean(),
      ]);
    return {
      source: 'mongodb' as const,
      targets: targets.map((d) => stripId(d) as unknown as TargetRecord),
      events: events.map((d) => stripId(d) as unknown as EventRecord),
      tracks: tracks.map((d) => stripId(d) as unknown as TrackRecord),
      cellZones: cellZones.map((d) => stripId(d) as unknown as CellZoneRecord),
      eventLinks: eventLinks.map((d) => stripId(d) as unknown as EventPersonLinkRecord),
      trackLinks: trackLinks.map((d) => stripId(d) as unknown as TrackPersonLinkRecord),
      governorates: governorates.map((d) => stripId(d) as unknown as GovernorateRecord),
      countries: countries.map((d) => stripId(d) as unknown as ContextCountryRecord),
    };
  }
  const seed = loadSeedData();
  return { source: 'seed' as const, ...seed };
}

export interface TargetsFilter {
  page: number;
  limit: number;
  search?: string;
  status?: string;
  nationality?: string;
  role?: string;
  cell?: string;
  minLinks?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export async function listTargets(filter: TargetsFilter): Promise<PaginatedResult<TargetRecord>> {
  const all = await fetchAllCollections();
  let items = all.targets;

  if (filter.status && filter.status !== 'all') {
    items = items.filter((t) => t.target_status === filter.status);
  }
  if (filter.nationality && filter.nationality !== 'all') {
    items = items.filter((t) => (t.nationality ?? 'غير محدد') === filter.nationality);
  }
  if (filter.role && filter.role !== 'all') {
    items = items.filter((t) => t.role === filter.role);
  }
  if (filter.cell && filter.cell !== 'all') {
    items = items.filter((t) => (t.affiliated_cell ?? 'بدون خلية') === filter.cell);
  }
  if (typeof filter.minLinks === 'number') {
    items = items.filter((t) => (t.actual_total_links ?? 0) >= filter.minLinks!);
  }
  if (filter.search) {
    const q = filter.search;
    items = items.filter(
      (t) =>
        includesText(t.code, q) ||
        includesText(t.full_name, q) ||
        includesText(t.affiliated_cell, q) ||
        includesText(t.district, q) ||
        includesText(t.sub_district, q) ||
        includesText(t.village, q) ||
        includesText(t.person_id, q),
    );
  }

  const sortBy = filter.sortBy || 'actual_total_links';
  const dir = filter.sortOrder === 'asc' ? 1 : -1;
  items = [...items].sort((a, b) => {
    const av = (a as unknown as Record<string, unknown>)[sortBy];
    const bv = (b as unknown as Record<string, unknown>)[sortBy];
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
    return String(av ?? '').localeCompare(String(bv ?? ''), 'ar') * dir;
  });

  return paginateArray(items, filter.page, filter.limit);
}

export async function getTargetDetail(personId: number): Promise<TargetDetailPayload | null> {
  const all = await fetchAllCollections();
  const target = all.targets.find((t) => t.person_id === personId);
  if (!target) return null;

  const eventLinks = all.eventLinks.filter((l) => l.person_id === personId);
  const trackLinks = all.trackLinks.filter((l) => l.person_id === personId);

  const eventIdSet = new Set(eventLinks.map((l) => l.event_id));
  const trackIdSet = new Set(trackLinks.map((l) => l.track_id));

  const events = all.events
    .filter((e) => eventIdSet.has(e.event_id))
    .sort((a, b) => (b.event_date || '').localeCompare(a.event_date || ''));
  const tracks = all.tracks
    .filter((t) => trackIdSet.has(t.track_id))
    .map((t) => ({ ...t, geometry: simplifyTrackGeometry(t.geometry, 0.0015) }))
    .sort((a, b) => (b.track_date || '').localeCompare(a.track_date || ''));

  return { target, events, tracks, eventLinks, trackLinks };
}

export interface EventsFilter {
  page: number;
  limit: number;
  search?: string;
  type?: string;
  district?: string;
  accuracy?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export async function listEvents(filter: EventsFilter): Promise<PaginatedResult<EventRecord>> {
  const all = await fetchAllCollections();
  let items = all.events;

  if (filter.type && filter.type !== 'all') {
    items = items.filter((e) => e.event_type === filter.type);
  }
  if (filter.district && filter.district !== 'all') {
    items = items.filter((e) => (e.district ?? 'غير محدد') === filter.district);
  }
  if (filter.accuracy && filter.accuracy !== 'all') {
    items = items.filter((e) => (e.location_accuracy ?? 'غير محدد') === filter.accuracy);
  }
  if (filter.dateFrom) {
    items = items.filter((e) => e.event_date >= filter.dateFrom!);
  }
  if (filter.dateTo) {
    items = items.filter((e) => e.event_date <= filter.dateTo!);
  }
  if (filter.search) {
    const q = filter.search;
    items = items.filter(
      (e) =>
        includesText(e.event_title, q) ||
        includesText(e.event_label, q) ||
        includesText(e.participants_summary, q) ||
        includesText(e.district, q) ||
        includesText(e.village, q) ||
        includesText(e.event_id, q),
    );
  }

  const sortBy = filter.sortBy || 'event_date';
  const dir = filter.sortOrder === 'asc' ? 1 : -1;
  items = [...items].sort((a, b) => {
    const av = (a as unknown as Record<string, unknown>)[sortBy];
    const bv = (b as unknown as Record<string, unknown>)[sortBy];
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
    return String(av ?? '').localeCompare(String(bv ?? ''), 'ar') * dir;
  });

  return paginateArray(items, filter.page, filter.limit);
}

export interface TracksFilter {
  page: number;
  limit: number;
  search?: string;
  mode?: string;
  lengthCategory?: string;
  dateFrom?: string;
  dateTo?: string;
  driverId?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export async function listTracks(filter: TracksFilter): Promise<PaginatedResult<TrackRecord>> {
  const all = await fetchAllCollections();
  let items = all.tracks;

  if (filter.mode && filter.mode !== 'all') {
    items = items.filter((t) => (t.mode_transport ?? 'غير محدد') === filter.mode);
  }
  if (filter.lengthCategory && filter.lengthCategory !== 'all') {
    items = items.filter((t) => t.length_category === filter.lengthCategory);
  }
  if (filter.dateFrom) {
    items = items.filter((t) => t.track_date >= filter.dateFrom!);
  }
  if (filter.dateTo) {
    items = items.filter((t) => t.track_date <= filter.dateTo!);
  }
  if (typeof filter.driverId === 'number') {
    items = items.filter((t) => t.driver_person_id === filter.driverId);
  }
  if (filter.search) {
    const q = filter.search;
    items = items.filter(
      (t) =>
        includesText(t.track_name, q) ||
        includesText(t.driver_name, q) ||
        includesText(t.starting_point, q) ||
        includesText(t.arrival_point, q) ||
        includesText(t.track_id, q),
    );
  }

  const sortBy = filter.sortBy || 'track_date';
  const dir = filter.sortOrder === 'asc' ? 1 : -1;
  items = [...items].sort((a, b) => {
    const av = (a as unknown as Record<string, unknown>)[sortBy];
    const bv = (b as unknown as Record<string, unknown>)[sortBy];
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
    return String(av ?? '').localeCompare(String(bv ?? ''), 'ar') * dir;
  });

  const paged = paginateArray(items, filter.page, filter.limit);
  // Keep list payloads super lean
  return {
    ...paged,
    items: paged.items.map((t) => ({
      ...t,
      geometry: simplifyTrackGeometry(t.geometry, 0.004),
    })),
  };
}

type AllCollections = Awaited<ReturnType<typeof fetchAllCollections>>;

function computeCells(all: AllCollections): CellSummary[] {
  const zoneByName = new Map(all.cellZones.map((z) => [z.cell_name, z]));
  const grouped = new Map<string, CellSummary>();

  for (const t of all.targets) {
    const key = t.affiliated_cell && t.affiliated_cell.trim() ? t.affiliated_cell.trim() : 'بدون خلية محددة';
    const existing = grouped.get(key) ?? {
      affiliated_cell: key,
      member_count: 0,
      active_count: 0,
      total_events: 0,
      total_tracks: 0,
      total_links: 0,
      area_km2: zoneByName.get(key)?.area_km2,
      zone: zoneByName.get(key) ?? null,
    };
    existing.member_count += 1;
    if (t.target_status === 'نشط') existing.active_count += 1;
    existing.total_events += t.actual_event_links ?? 0;
    existing.total_tracks += t.actual_track_links ?? 0;
    existing.total_links += t.actual_total_links ?? 0;
    grouped.set(key, existing);
  }

  return Array.from(grouped.values()).sort((a, b) => b.total_links - a.total_links || b.member_count - a.member_count);
}

export async function listCells(): Promise<CellSummary[]> {
  return computeCells(await fetchAllCollections());
}

function computeQaIssues(all: AllCollections): QaIssueRecord[] {
  const issues: QaIssueRecord[] = [];
  for (const t of all.targets) {
    if (t.qa_flag) issues.push({ table_name: 'targets', record_id: t.person_id, label: t.code, qa_flag: t.qa_flag });
  }
  for (const e of all.events) {
    if (e.qa_flag) issues.push({ table_name: 'events', record_id: e.event_id, label: e.event_title, qa_flag: e.qa_flag });
  }
  for (const tr of all.tracks) {
    if (tr.qa_flag) issues.push({ table_name: 'tracks', record_id: tr.track_id, label: tr.track_name || `مسار #${tr.track_id}`, qa_flag: tr.qa_flag });
  }
  for (const l of all.eventLinks) {
    if (l.qa_flag) issues.push({ table_name: 'event_person_links', record_id: l.link_id, label: l.target_code_raw || `رابط #${l.link_id}`, qa_flag: l.qa_flag });
  }
  for (const l of all.trackLinks) {
    if (l.qa_flag) issues.push({ table_name: 'track_person_links', record_id: l.link_id, label: l.target_code_raw || `رابط #${l.link_id}`, qa_flag: l.qa_flag });
  }
  return issues;
}

export async function listQaIssues(): Promise<QaIssueRecord[]> {
  return computeQaIssues(await fetchAllCollections());
}

export async function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  // Single parallel DB fetch instead of 3 redundant round-trips (24 -> 8 queries!)
  const all = await fetchAllCollections();
  const qaIssues = computeQaIssues(all);
  const cells = computeCells(all);

  const totalTrackKm = all.tracks.reduce((acc, t) => acc + (t.calc_length_km || 0), 0);
  const avgTrackKm = all.tracks.length > 0 ? totalTrackKm / all.tracks.length : 0;

  const timelineMap = new Map<string, { date: string; events: number; tracks: number }>();
  for (const e of all.events) {
    if (!e.event_date) continue;
    const row = timelineMap.get(e.event_date) ?? { date: e.event_date, events: 0, tracks: 0 };
    row.events += 1;
    timelineMap.set(e.event_date, row);
  }
  for (const tr of all.tracks) {
    if (!tr.track_date) continue;
    const row = timelineMap.get(tr.track_date) ?? { date: tr.track_date, events: 0, tracks: 0 };
    row.tracks += 1;
    timelineMap.set(tr.track_date, row);
  }
  const timeline = Array.from(timelineMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const dates = timeline.map((t) => t.date);

  return {
    dataSource: all.source,
    totals: {
      targets: all.targets.length,
      activeTargets: all.targets.filter((t) => t.target_status === 'نشط').length,
      events: all.events.length,
      tracks: all.tracks.length,
      links: all.eventLinks.length + all.trackLinks.length,
      totalTrackKm: Math.round(totalTrackKm * 10) / 10,
      avgTrackKm: Math.round(avgTrackKm * 10) / 10,
      qaIssues: qaIssues.length,
    },
    dateRange: {
      minDate: dates[0] ?? '2026-11-18',
      maxDate: dates[dates.length - 1] ?? '2026-12-24',
    },
    targetsByStatus: countBy(all.targets.map((t) => t.target_status)),
    targetsByNationality: countBy(all.targets.map((t) => t.nationality)).slice(0, 8),
    targetsByRole: countBy(all.targets.map((t) => t.role)),
    eventsByType: countBy(all.events.map((e) => e.event_type)),
    eventsByDistrict: countBy(all.events.map((e) => e.district)).slice(0, 10),
    tracksByMode: countBy(all.tracks.map((t) => t.mode_transport)),
    tracksByLengthCategory: countBy(all.tracks.map((t) => t.length_category)),
    timeline,
    topTargets: [...all.targets]
      .sort((a, b) => (b.actual_total_links ?? 0) - (a.actual_total_links ?? 0))
      .slice(0, 10),
    topCells: cells.filter((c) => c.affiliated_cell !== 'بدون خلية محددة').slice(0, 10),
  };
}

export async function getMapGeoJson(opts: {
  dateFrom?: string;
  dateTo?: string;
  status?: string;
  eventType?: string;
  cell?: string;
  mode?: string;
  includeContext?: boolean;
  tolerance?: number;
}): Promise<MapGeoJsonPayload> {
  const all = await fetchAllCollections();
  const tol = opts.tolerance ?? 0.0022;

  let targets = all.targets;
  if (opts.status && opts.status !== 'all') {
    targets = targets.filter((t) => t.target_status === opts.status);
  }
  if (opts.cell && opts.cell !== 'all') {
    targets = targets.filter((t) => (t.affiliated_cell ?? 'بدون خلية') === opts.cell);
  }

  let events = all.events;
  if (opts.eventType && opts.eventType !== 'all') {
    events = events.filter((e) => e.event_type === opts.eventType);
  }
  if (opts.dateFrom) events = events.filter((e) => e.event_date >= opts.dateFrom!);
  if (opts.dateTo) events = events.filter((e) => e.event_date <= opts.dateTo!);

  let tracks = all.tracks;
  if (opts.mode && opts.mode !== 'all') {
    tracks = tracks.filter((t) => (t.mode_transport ?? 'غير محدد') === opts.mode);
  }
  if (opts.dateFrom) tracks = tracks.filter((t) => t.track_date >= opts.dateFrom!);
  if (opts.dateTo) tracks = tracks.filter((t) => t.track_date <= opts.dateTo!);

  return {
    dataSource: all.source,
    targets,
    events,
    tracks: tracks.map((t) => ({
      ...t,
      geometry: simplifyTrackGeometry(t.geometry, tol),
    })),
    cellZones: all.cellZones,
    governorates: opts.includeContext === false ? [] : all.governorates,
    countries: opts.includeContext === false ? [] : all.countries,
  };
}
