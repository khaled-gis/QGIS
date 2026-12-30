export type GeoJsonPoint = {
  type: 'Point';
  coordinates: [number, number]; // [lng, lat]
};

export type GeoJsonMultiLineString = {
  type: 'MultiLineString';
  coordinates: number[][][];
};

export type GeoJsonLineString = {
  type: 'LineString';
  coordinates: number[][];
};

export type GeoJsonPolygon = {
  type: 'Polygon';
  coordinates: number[][][];
};

export type GeoJsonMultiPolygon = {
  type: 'MultiPolygon';
  coordinates: number[][][][];
};

export interface TargetRecord {
  fid?: number;
  person_id: number;
  code: string;
  first_name?: string | null;
  father_name?: string | null;
  mother_name?: string | null;
  surname?: string | null;
  full_name: string;
  alias?: string | null;
  nationality?: string | null;
  date_birth?: string | null;
  original_governorate?: string | null;
  governorate_residence?: string | null;
  district?: string | null;
  sub_district?: string | null;
  village?: string | null;
  role: string;
  target_status: string;
  affiliated_cell?: string | null;
  threat_level?: number | null;
  reported_total_links?: number | null;
  actual_event_links: number;
  actual_track_links: number;
  actual_total_links: number;
  activity_tier: string;
  coordinate_accuracy?: string | null;
  coordinate_check?: string | null;
  longitude: number;
  latitude: number;
  last_activity_date?: string | null;
  linked_events_list?: string | null;
  linked_tracks_list?: string | null;
  additional_notes?: string | null;
  qa_flag?: string | null;
  geom_lng: number;
  geom_lat: number;
}

export interface EventRecord {
  fid?: number;
  event_id: number;
  event_type: string;
  event_title: string;
  event_label: string;
  governorate?: string | null;
  district?: string | null;
  sub_district?: string | null;
  village?: string | null;
  neighborhood?: string | null;
  location_accuracy?: string | null;
  event_date: string;
  event_month: string;
  linked_persons_count: number;
  participants_summary?: string | null;
  additional_notes?: string | null;
  qa_flag?: string | null;
  geom_lng: number;
  geom_lat: number;
}

export interface TrackRecord {
  fid?: number;
  track_id: number;
  track_name?: string | null;
  driver_person_id?: number | null;
  driver_name?: string | null;
  starting_point?: string | null;
  arrival_point?: string | null;
  mode_transport?: string | null;
  track_frequency?: string | null;
  calc_length_km: number;
  length_category?: string | null;
  track_date: string;
  track_month: string;
  qa_flag?: string | null;
  geometry: GeoJsonMultiLineString | GeoJsonLineString;
}

export interface CellZoneRecord {
  fid?: number;
  cell_name: string;
  member_count: number;
  active_count: number;
  total_links: number;
  area_km2: number;
  zone_label: string;
  geometry: GeoJsonPolygon | GeoJsonMultiPolygon;
}

export interface CellSummary {
  affiliated_cell: string;
  member_count: number;
  active_count: number;
  total_events: number;
  total_tracks: number;
  total_links: number;
  area_km2?: number;
  zone?: CellZoneRecord | null;
}

export interface EventPersonLinkRecord {
  fid?: number;
  link_id: number;
  event_id: number;
  person_id: number | null;
  person_role?: string | null;
  behavior_notes?: string | null;
  target_code_raw?: string | null;
  arrival_time?: number | null;
  departure_time?: number | null;
  qa_flag?: string | null;
}

export interface TrackPersonLinkRecord {
  fid?: number;
  link_id: number;
  track_id: number;
  person_id: number | null;
  person_role?: string | null;
  notes?: string | null;
  target_code_raw?: string | null;
  qa_flag?: string | null;
}

export interface QaIssueRecord {
  table_name: string;
  record_id: number | string;
  label: string;
  qa_flag: string;
}

export interface GovernorateRecord {
  name_en: string;
  name_ar: string;
  geometry: GeoJsonPolygon | GeoJsonMultiPolygon;
}

export interface ContextCountryRecord {
  iso_a3: string;
  name_en: string;
  name_ar: string;
  is_syria: number;
  geometry: GeoJsonPolygon | GeoJsonMultiPolygon;
}

export interface TargetDetailPayload {
  target: TargetRecord;
  events: EventRecord[];
  tracks: TrackRecord[];
  eventLinks: EventPersonLinkRecord[];
  trackLinks: TrackPersonLinkRecord[];
}

export interface AnalyticsSummary {
  dataSource: 'mongodb' | 'seed';
  totals: {
    targets: number;
    activeTargets: number;
    events: number;
    tracks: number;
    links: number;
    totalTrackKm: number;
    avgTrackKm: number;
    qaIssues: number;
  };
  dateRange: {
    minDate: string;
    maxDate: string;
  };
  targetsByStatus: Array<{ name: string; value: number }>;
  targetsByNationality: Array<{ name: string; value: number }>;
  targetsByRole: Array<{ name: string; value: number }>;
  eventsByType: Array<{ name: string; value: number }>;
  eventsByDistrict: Array<{ name: string; value: number }>;
  tracksByMode: Array<{ name: string; value: number }>;
  tracksByLengthCategory: Array<{ name: string; value: number }>;
  timeline: Array<{ date: string; events: number; tracks: number }>;
  topTargets: TargetRecord[];
  topCells: CellSummary[];
}

export interface MapGeoJsonPayload {
  dataSource: 'mongodb' | 'seed';
  targets: TargetRecord[];
  events: EventRecord[];
  tracks: TrackRecord[];
  cellZones: CellZoneRecord[];
  governorates: GovernorateRecord[];
  countries: ContextCountryRecord[];
}
