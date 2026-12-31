export type ImportEntity = 'events' | 'targets' | 'tracks';

export interface GpkgLayerInfo {
  tableName: string;
  geomColumn: string | null;
  geometryType: string | null;
  srsId: number | null;
  rowCount: number;
  columns: string[];
  suggestedEntity: ImportEntity | null;
}

export interface ParsedPoint {
  type: 'Point';
  coordinates: [number, number];
}

export interface ParsedLineString {
  type: 'LineString';
  coordinates: Array<[number, number]>;
}

export interface ParsedMultiLineString {
  type: 'MultiLineString';
  coordinates: Array<Array<[number, number]>>;
}

export type ParsedGeometry = ParsedPoint | ParsedLineString | ParsedMultiLineString | null;

// WGS84 ellipsoid constants for exact EPSG:3395 inverse Mercator
const WGS84_A = 6378137.0;
const WGS84_F = 1 / 298.257223563;
const WGS84_E = Math.sqrt(2 * WGS84_F - WGS84_F * WGS84_F);
const RAD_TO_DEG = 180 / Math.PI;

export function convertCoordToWgs84(
  x: number,
  y: number,
  srsId: number | null,
): [number, number] {
  if (!srsId || srsId === 4326) {
    return [x, y];
  }
  if (srsId === 3857 || srsId === 900913) {
    const lng = (x / WGS84_A) * RAD_TO_DEG;
    const lat = (2 * Math.atan(Math.exp(y / WGS84_A)) - Math.PI / 2) * RAD_TO_DEG;
    return [lng, lat];
  }
  if (srsId === 3395) {
    const lng = (x / WGS84_A) * RAD_TO_DEG;
    const ts = Math.exp(-y / WGS84_A);
    let phi = Math.PI / 2 - 2 * Math.atan(ts);
    for (let i = 0; i < 10; i++) {
      const con = WGS84_E * Math.sin(phi);
      const next =
        Math.PI / 2 -
        2 * Math.atan(ts * Math.pow((1 - con) / (1 + con), WGS84_E / 2));
      if (Math.abs(next - phi) < 1e-12) {
        phi = next;
        break;
      }
      phi = next;
    }
    return [lng, phi * RAD_TO_DEG];
  }
  return [x, y];
}

function roundCoord(v: number): number {
  return Math.round(v * 1e6) / 1e6;
}

class BinaryReader {
  private view: DataView;
  offset: number;
  littleEndian: boolean;

  constructor(bytes: Uint8Array, startOffset = 0, littleEndian = true) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.offset = startOffset;
    this.littleEndian = littleEndian;
  }

  get remaining(): number {
    return this.view.byteLength - this.offset;
  }

  readUint8(): number {
    const v = this.view.getUint8(this.offset);
    this.offset += 1;
    return v;
  }

  readUint32(): number {
    const v = this.view.getUint32(this.offset, this.littleEndian);
    this.offset += 4;
    return v;
  }

  readInt32(): number {
    const v = this.view.getInt32(this.offset, this.littleEndian);
    this.offset += 4;
    return v;
  }

  readFloat64(): number {
    const v = this.view.getFloat64(this.offset, this.littleEndian);
    this.offset += 8;
    return v;
  }
}

function readWkbPointCoords(reader: BinaryReader, stride: number, srsId: number | null): [number, number] {
  const x = reader.readFloat64();
  const y = reader.readFloat64();
  if (stride > 2) {
    reader.offset += (stride - 2) * 8;
  }
  const [lng, lat] = convertCoordToWgs84(x, y, srsId);
  return [roundCoord(lng), roundCoord(lat)];
}

function parseWkbGeometry(bytes: Uint8Array, offset: number, srsId: number | null): ParsedGeometry {
  if (offset >= bytes.byteLength) return null;
  const reader = new BinaryReader(bytes, offset, true);
  const byteOrder = reader.readUint8();
  reader.littleEndian = byteOrder === 1;

  let rawType = reader.readUint32();
  let hasZ = false;
  let hasM = false;

  // Handle PostGIS EWKB flags if present
  if ((rawType & 0x80000000) !== 0) {
    hasZ = true;
    rawType &= ~0x80000000;
  }
  if ((rawType & 0x40000000) !== 0) {
    hasM = true;
    rawType &= ~0x40000000;
  }
  if ((rawType & 0x20000000) !== 0) {
    rawType &= ~0x20000000;
    reader.readUint32(); // skip inline SRID
  }

  // Handle ISO WKB type offsets (1000=Z, 2000=M, 3000=ZM)
  if (rawType >= 3000) {
    hasZ = true;
    hasM = true;
  } else if (rawType >= 2000) {
    hasM = true;
  } else if (rawType >= 1000) {
    hasZ = true;
  }

  const baseType = rawType % 1000;
  const stride = 2 + (hasZ ? 1 : 0) + (hasM ? 1 : 0);

  if (baseType === 1) {
    // Point
    const pt = readWkbPointCoords(reader, stride, srsId);
    if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return null;
    return { type: 'Point', coordinates: pt };
  }

  if (baseType === 2) {
    // LineString
    const count = reader.readUint32();
    const coords: Array<[number, number]> = [];
    for (let i = 0; i < count; i++) {
      const pt = readWkbPointCoords(reader, stride, srsId);
      if (Number.isFinite(pt[0]) && Number.isFinite(pt[1])) coords.push(pt);
    }
    return coords.length > 0 ? { type: 'LineString', coordinates: coords } : null;
  }

  if (baseType === 4) {
    // MultiPoint -> take first valid point for point layers
    const count = reader.readUint32();
    for (let i = 0; i < count; i++) {
      const sub = parseWkbGeometry(bytes, reader.offset, srsId);
      if (sub?.type === 'Point') return sub;
    }
    return null;
  }

  if (baseType === 5) {
    // MultiLineString
    const count = reader.readUint32();
    const lines: Array<Array<[number, number]>> = [];
    for (let i = 0; i < count; i++) {
      const subOrder = reader.readUint8();
      const prevEndian = reader.littleEndian;
      reader.littleEndian = subOrder === 1;
      let subRaw = reader.readUint32();
      let subZ = false;
      let subM = false;
      if ((subRaw & 0x80000000) !== 0) { subZ = true; subRaw &= ~0x80000000; }
      if ((subRaw & 0x40000000) !== 0) { subM = true; subRaw &= ~0x40000000; }
      if ((subRaw & 0x20000000) !== 0) { subRaw &= ~0x20000000; reader.readUint32(); }
      if (subRaw >= 3000) { subZ = true; subM = true; }
      else if (subRaw >= 2000) { subM = true; }
      else if (subRaw >= 1000) { subZ = true; }
      const subStride = 2 + (subZ ? 1 : 0) + (subM ? 1 : 0);
      const ptCount = reader.readUint32();
      const line: Array<[number, number]> = [];
      for (let j = 0; j < ptCount; j++) {
        const pt = readWkbPointCoords(reader, subStride, srsId);
        if (Number.isFinite(pt[0]) && Number.isFinite(pt[1])) line.push(pt);
      }
      if (line.length > 0) lines.push(line);
      reader.littleEndian = prevEndian;
    }
    return lines.length > 0 ? { type: 'MultiLineString', coordinates: lines } : null;
  }

  return null;
}

/**
 * Decodes an OGC GeoPackage binary geometry BLOB (GP header + envelope + WKB)
 * and reprojects EPSG:3395 / EPSG:3857 geometries to EPSG:4326 (WGS 84).
 */
export function parseGpkgGeometryBlob(
  blob: Uint8Array | null | undefined,
  fallbackSrsId: number | null = 4326,
): ParsedGeometry {
  if (!blob || blob.byteLength < 8) return null;
  // Verify 'GP' magic bytes
  if (blob[0] !== 0x47 || blob[1] !== 0x50) {
    return parseWkbGeometry(blob, 0, fallbackSrsId);
  }
  const flags = blob[3];
  const isEmpty = (flags & 0x10) !== 0;
  if (isEmpty) return null;

  const headerLE = (flags & 0x01) !== 0;
  const envIndicator = (flags >> 1) & 0x07;
  const envBytes =
    envIndicator === 1 ? 32 : envIndicator === 2 || envIndicator === 3 ? 48 : envIndicator === 4 ? 64 : 0;

  const headerReader = new BinaryReader(blob, 4, headerLE);
  const blobSrsId = headerReader.readInt32();
  const srsId = blobSrsId > 0 ? blobSrsId : fallbackSrsId;
  const wkbOffset = 8 + envBytes;
  if (wkbOffset >= blob.byteLength) return null;

  return parseWkbGeometry(blob, wkbOffset, srsId);
}

export function normalizeArabicDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function normalizeDateIso(val: unknown): string | undefined {
  if (val === null || val === undefined) return undefined;
  const raw = normalizeArabicDigits(String(val)).trim();
  if (!raw || raw.toUpperCase() === 'NULL') return undefined;

  // Already YYYY-MM-DD or ISO timestamp
  const iso = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return undefined;
}

function cleanStr(val: unknown): string | undefined {
  if (val === null || val === undefined) return undefined;
  const s = String(val).trim();
  if (!s || s.toUpperCase() === 'NULL') return undefined;
  return s;
}

function cleanNum(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const s = normalizeArabicDigits(String(val)).trim().replace(/,/g, '');
  if (!s || s.toUpperCase() === 'NULL') return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

function pick(row: Record<string, unknown>, keys: string[]): unknown {
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    lowerMap.set(k.trim().toLowerCase(), v);
  }
  for (const key of keys) {
    const val = lowerMap.get(key.trim().toLowerCase());
    if (val !== undefined && val !== null && String(val).trim() !== '' && String(val).trim().toUpperCase() !== 'NULL') {
      return val;
    }
  }
  return undefined;
}

function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const dLat = ((b[1] - a[1]) * Math.PI) / 180;
  const dLng = ((b[0] - a[0]) * Math.PI) / 180;
  const lat1 = (a[1] * Math.PI) / 180;
  const lat2 = (b[1] * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function computeLineLengthKm(geom: ParsedLineString | ParsedMultiLineString): number {
  const lines = geom.type === 'LineString' ? [geom.coordinates] : geom.coordinates;
  let total = 0;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      total += haversineKm(line[i - 1], line[i]);
    }
  }
  return Math.round(total * 100) / 100;
}

export function detectEntityFromTable(tableName: string, columns: string[]): ImportEntity | null {
  const t = tableName.toLowerCase();
  if (t.includes('link') || t.includes('governorate') || t.includes('country') || t.includes('zone') || t.startsWith('v_')) {
    return null;
  }
  if (t.includes('event')) return 'events';
  if (t.includes('track')) return 'tracks';
  if (t.includes('target') || t.includes('person')) return 'targets';

  const cols = new Set(columns.map((c) => c.trim().toLowerCase()));
  if (cols.has('event_id')) return 'events';
  if (cols.has('track_id')) return 'tracks';
  if (cols.has('person_id')) return 'targets';
  return null;
}

export function mapRawGpkgRowToImport(
  entity: ImportEntity,
  raw: Record<string, unknown>,
  geom: ParsedGeometry,
  fallbackIndex: number,
): Record<string, unknown> {
  if (entity === 'targets') {
    const pt = geom?.type === 'Point' ? geom.coordinates : null;
    const lng = cleanNum(pick(raw, ['longitude', 'geom_lng', 'خط الطول', 'lng', 'lon'])) ?? pt?.[0];
    const lat = cleanNum(pick(raw, ['latitude', 'geom_lat', 'خط العرض', 'lat'])) ?? pt?.[1];
    const code =
      cleanStr(pick(raw, ['code', 'alias', 'first_name', 'full_name', 'name'])) ||
      `هدف-${fallbackIndex}`;
    const fullName =
      cleanStr(pick(raw, ['full_name'])) ||
      [pick(raw, ['first_name']), pick(raw, ["father's_name", 'father_name']), pick(raw, ['surname'])]
        .map(cleanStr)
        .filter(Boolean)
        .join(' ') ||
      code;

    const out: Record<string, unknown> = {
      person_id: cleanNum(pick(raw, ['person_id', 'fid'])) ?? fallbackIndex,
      code,
      full_name: fullName,
      role: cleanStr(pick(raw, ['role'])) || 'غير محدد',
      target_status: cleanStr(pick(raw, ['target_status'])) || 'نشط',
    };
    if (lng !== undefined) out.longitude = lng;
    if (lat !== undefined) out.latitude = lat;
    const optMap: Array<[string, string[]]> = [
      ['nationality', ['nationality']],
      ['governorate_residence', ['governorate_residence']],
      ['district', ['district']],
      ['sub_district', ['sub_district', 'sub-district']],
      ['village', ['village']],
      ['affiliated_cell', ['affiliated_cell']],
      ['coordinate_accuracy', ['coordinate_accuracy']],
      ['additional_notes', ['additional_notes']],
    ];
    for (const [targetKey, srcKeys] of optMap) {
      const v = cleanStr(pick(raw, srcKeys));
      if (v) out[targetKey] = v;
    }
    const lastDate = normalizeDateIso(pick(raw, ['last_activity_date', 'date_discovery']));
    if (lastDate) out.last_activity_date = lastDate;
    return out;
  }

  if (entity === 'events') {
    const pt = geom?.type === 'Point' ? geom.coordinates : null;
    const lng = cleanNum(pick(raw, ['geom_lng', 'longitude', 'lng', 'lon'])) ?? pt?.[0];
    const lat = cleanNum(pick(raw, ['geom_lat', 'latitude', 'lat'])) ?? pt?.[1];
    const eventType = cleanStr(pick(raw, ['event_type'])) || 'لقاء';
    const district = cleanStr(pick(raw, ['district']));
    const village = cleanStr(pick(raw, ['village']));
    const eventId = cleanNum(pick(raw, ['event_id', 'fid'])) ?? fallbackIndex;
    const title =
      cleanStr(pick(raw, ['event_title', 'event_label'])) ||
      `${eventType} — ${village || district || `#${eventId}`}`;
    const eventDate = normalizeDateIso(pick(raw, ['event_date']));

    const out: Record<string, unknown> = {
      event_id: eventId,
      event_type: eventType,
      event_title: title,
      event_label: cleanStr(pick(raw, ['event_label'])) || title,
    };
    if (eventDate) out.event_date = eventDate;
    if (lng !== undefined) out.geom_lng = lng;
    if (lat !== undefined) out.geom_lat = lat;
    const optMap: Array<[string, string[]]> = [
      ['governorate', ['governorate']],
      ['district', ['district']],
      ['sub_district', ['sub_district', 'sub-district']],
      ['village', ['village']],
      ['neighborhood', ['neighborhood']],
      ['location_accuracy', ['location_accuracy', 'event_location_classification']],
      ['participants_summary', ['participants_summary']],
      ['additional_notes', ['additional_notes', 'additional_notes_about_the_event']],
    ];
    for (const [k, srcKeys] of optMap) {
      const v = cleanStr(pick(raw, srcKeys));
      if (v) out[k] = v;
    }
    const linked = cleanNum(pick(raw, ['linked_persons_count']));
    if (linked !== undefined) out.linked_persons_count = Math.max(0, Math.round(linked));
    return out;
  }

  // tracks
  const trackGeom =
    geom?.type === 'LineString' || geom?.type === 'MultiLineString' ? geom : undefined;
  const trackId = cleanNum(pick(raw, ['track_id', 'fid'])) ?? fallbackIndex;
  const trackDate = normalizeDateIso(pick(raw, ['track_date']));
  const trackName =
    cleanStr(pick(raw, ['track_name', 'name'])) || `مسار #${trackId}`;
  const rawLen = cleanNum(pick(raw, ['calc_length_km', 'track_length']));
  const calcLen =
    rawLen !== undefined && rawLen >= 0
      ? Math.round(rawLen * 100) / 100
      : trackGeom
        ? computeLineLengthKm(trackGeom)
        : 0;

  const out: Record<string, unknown> = {
    track_id: trackId,
    track_name: trackName,
    mode_transport: cleanStr(pick(raw, ['mode_transport', 'mode_transport_used'])) || 'سيارة',
    calc_length_km: calcLen,
  };
  if (trackDate) out.track_date = trackDate;
  if (trackGeom) out.geometry = trackGeom;
  const driverId = cleanNum(pick(raw, ['driver_person_id']));
  if (driverId !== undefined && driverId > 0) out.driver_person_id = Math.round(driverId);
  const driverName = cleanStr(pick(raw, ['driver_name']));
  if (driverName) out.driver_name = driverName;
  const startPt = cleanStr(pick(raw, ['starting_point']));
  if (startPt) out.starting_point = startPt;
  const endPt = cleanStr(pick(raw, ['arrival_point']));
  if (endPt) out.arrival_point = endPt;
  const lengthCat = cleanStr(pick(raw, ['length_category']));
  if (lengthCat) out.length_category = lengthCat;
  return out;
}

export interface OpenedGpkg {
  layers: GpkgLayerInfo[];
  extractRows: (tableName: string, entity: ImportEntity) => Array<Record<string, unknown>>;
  close: () => void;
}

function escapeSqlIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

/**
 * Opens a GeoPackage (.gpkg / SQLite) entirely in the browser using sql.js WASM.
 * Nothing is uploaded to a server until the user confirms Dry Run / Commit.
 */
export async function openGpkgFile(file: File): Promise<OpenedGpkg> {
  const initSqlJs = (await import('sql.js')).default;
  const SQL = await initSqlJs({
    locateFile: () => '/sql-wasm.wasm',
  });
  const buf = await file.arrayBuffer();
  const db = new SQL.Database(new Uint8Array(buf));

  const geomMeta = new Map<string, { col: string; type: string; srsId: number | null }>();
  try {
    const res = db.exec(
      'SELECT table_name, column_name, geometry_type_name, srs_id FROM gpkg_geometry_columns',
    );
    if (res[0]) {
      for (const r of res[0].values) {
        geomMeta.set(String(r[0]), {
          col: String(r[1]),
          type: String(r[2]),
          srsId: r[3] !== null && r[3] !== undefined ? Number(r[3]) : null,
        });
      }
    }
  } catch {
    // Non-standard SQLite fallback if gpkg_geometry_columns is absent
  }

  let tableNames: string[] = [];
  try {
    const res = db.exec(
      "SELECT table_name FROM gpkg_contents WHERE data_type = 'features' OR data_type = 'attributes' ORDER BY table_name",
    );
    if (res[0]) {
      tableNames = res[0].values.map((r) => String(r[0]));
    }
  } catch {
    const res = db.exec(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'gpkg_%' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'rtree_%' ORDER BY name",
    );
    if (res[0]) {
      tableNames = res[0].values.map((r) => String(r[0]));
    }
  }

  const layers: GpkgLayerInfo[] = [];
  for (const tableName of tableNames) {
    if (tableName.startsWith('v_') || tableName.startsWith('rtree_')) continue;
    try {
      const infoRes = db.exec(`PRAGMA table_info(${escapeSqlIdent(tableName)})`);
      const columns = infoRes[0] ? infoRes[0].values.map((c) => String(c[1])) : [];
      const countRes = db.exec(`SELECT COUNT(*) FROM ${escapeSqlIdent(tableName)}`);
      const rowCount = countRes[0] ? Number(countRes[0].values[0][0]) : 0;
      const g = geomMeta.get(tableName);
      layers.push({
        tableName,
        geomColumn: g?.col ?? null,
        geometryType: g?.type ?? null,
        srsId: g?.srsId ?? null,
        rowCount,
        columns,
        suggestedEntity: detectEntityFromTable(tableName, columns),
      });
    } catch {
      // Skip unreadable virtual tables/views
    }
  }

  const extractRows = (tableName: string, entity: ImportEntity): Array<Record<string, unknown>> => {
    const layer = layers.find((l) => l.tableName === tableName);
    if (!layer) return [];
    const stmt = db.prepare(`SELECT * FROM ${escapeSqlIdent(tableName)}`);
    const rows: Array<Record<string, unknown>> = [];
    let idx = 1;
    while (stmt.step()) {
      const raw = stmt.getAsObject() as Record<string, unknown>;
      const geomBlob = layer.geomColumn ? (raw[layer.geomColumn] as Uint8Array | null) : null;
      const parsedGeom = geomBlob ? parseGpkgGeometryBlob(geomBlob, layer.srsId) : null;
      if (layer.geomColumn) delete raw[layer.geomColumn];
      rows.push(mapRawGpkgRowToImport(entity, raw, parsedGeom, idx));
      idx += 1;
    }
    stmt.free();
    return rows;
  };

  return {
    layers,
    extractRows,
    close: () => {
      try {
        db.close();
      } catch {
        // already closed
      }
    },
  };
}
