import { describe, expect, it } from 'vitest';
import {
  convertCoordToWgs84,
  detectEntityFromTable,
  mapRawGpkgRowToImport,
  normalizeDateIso,
  parseGpkgGeometryBlob,
} from '@/features/import/lib/gpkgParser';

function makeGpkgPointBlob(lng: number, lat: number, srsId = 4326): Uint8Array {
  // GP header (8 bytes, no envelope) + WKB Point LE (21 bytes) = 29 bytes
  const buf = new ArrayBuffer(29);
  const view = new DataView(buf);
  view.setUint8(0, 0x47); // 'G'
  view.setUint8(1, 0x50); // 'P'
  view.setUint8(2, 0x00); // version
  view.setUint8(3, 0x01); // flags: LE, no envelope
  view.setInt32(4, srsId, true);
  view.setUint8(8, 0x01); // WKB LE
  view.setUint32(9, 1, true); // Point
  view.setFloat64(13, lng, true);
  view.setFloat64(21, lat, true);
  return new Uint8Array(buf);
}

describe('GeoPackage (.gpkg) browser parser', () => {
  it('decodes GP binary point header and WKB coordinates', () => {
    const blob = makeGpkgPointBlob(36.6805, 36.2021, 4326);
    const geom = parseGpkgGeometryBlob(blob, 4326);
    expect(geom).toEqual({ type: 'Point', coordinates: [36.6805, 36.2021] });
  });

  it('reprojects EPSG:3395 World Mercator (TRACK_SYRIA.gpkg) accurately to WGS 84', () => {
    // Approx Idlib (36.6339 E, 35.9306 N) in EPSG:3395 meters
    const [lng, lat] = convertCoordToWgs84(4078067.7, 4266304.6, 3395);
    expect(lng).toBeCloseTo(36.6339, 3);
    expect(lat).toBeCloseTo(35.9306, 2);
  });

  it('normalizes Arabic-Indic and slash dates to YYYY-MM-DD', () => {
    expect(normalizeDateIso('٢٠٢٦/١٢/٠٥')).toBe('2026-12-05');
    expect(normalizeDateIso('05/12/2026')).toBe('2026-12-05');
    expect(normalizeDateIso('2026-12-31')).toBe('2026-12-31');
    expect(normalizeDateIso('NULL')).toBeUndefined();
  });

  it('auto-detects layers and maps raw QGIS column names', () => {
    expect(detectEntityFromTable('events_table', ['Event_ID', 'Event_Date'])).toBe('events');
    expect(detectEntityFromTable('tracks_table', ['Track_ID', 'Name'])).toBe('tracks');
    expect(detectEntityFromTable('syria_targets', ['Person_ID', 'Code'])).toBe('targets');
    expect(detectEntityFromTable('event_person_links', ['link_id', 'event_id'])).toBeNull();

    const mapped = mapRawGpkgRowToImport(
      'events',
      {
        Event_ID: 151,
        Event_Type: 'لقاء',
        District: 'إدلب',
        Village: 'سرمين',
        Event_Date: '٢٠٢٦-١٢-٣١',
      },
      { type: 'Point', coordinates: [36.72, 35.9] },
      1,
    );
    expect(mapped).toMatchObject({
      event_id: 151,
      event_type: 'لقاء',
      event_date: '2026-12-31',
      geom_lng: 36.72,
      geom_lat: 35.9,
      district: 'إدلب',
      village: 'سرمين',
    });
  });
});
