import { describe, expect, it } from 'vitest';
import { convertSheetDataToRows } from '@/features/import/lib/excelParser';

describe('Excel (.xlsx) sheet row converter', () => {
  it('converts native Excel Date cells, Arabic headers, and skips blank rows', () => {
    const sheetData = [
      ['Person_ID', 'Code', 'Role', 'Target_Status', 'خط الطول', 'خط العرض', 'Last_Activity_Date'],
      [841, 'أبو كريم', 'عنصر تنفيذي', 'نشط', 36.519, 36.212, new Date('2026-12-31T00:00:00.000Z')],
      [null, '', null, null, null, null, null],
      [842, 'أبو أحمد', 'سائق', 'خامل', '36.612', '36.144', '٢٠٢٦/١٢/٢٩'],
    ];

    const rows = convertSheetDataToRows(sheetData, 'targets');
    expect(rows.length).toBe(2);
    expect(rows[0]).toMatchObject({
      person_id: 841,
      code: 'أبو كريم',
      longitude: 36.519,
      latitude: 36.212,
      last_activity_date: '2026-12-31',
    });
    expect(rows[1]).toMatchObject({
      person_id: 842,
      code: 'أبو أحمد',
      longitude: 36.612,
      latitude: 36.144,
      last_activity_date: '2026-12-29',
    });
  });

  it('converts event rows and handles inline GeoJSON for tracks', () => {
    const eventRows = convertSheetDataToRows(
      [
        ['event_id', 'event_type', 'event_title', 'event_date', 'geom_lng', 'geom_lat'],
        [151, 'لقاء', 'لقاء تجريبي', new Date('2026-12-31T00:00:00.000Z'), 36.64, 36.21],
      ],
      'events',
    );
    expect(eventRows[0]).toMatchObject({
      event_id: 151,
      event_type: 'لقاء',
      event_date: '2026-12-31',
      geom_lng: 36.64,
      geom_lat: 36.21,
    });

    const trackRows = convertSheetDataToRows(
      [
        ['track_id', 'track_name', 'track_date', 'geometry'],
        [183, 'مسار 183', '2026-12-31', JSON.stringify({ type: 'LineString', coordinates: [[36.6, 35.9], [36.7, 35.95]] })],
      ],
      'tracks',
    );
    expect(trackRows[0]).toMatchObject({
      track_id: 183,
      track_name: 'مسار 183',
      track_date: '2026-12-31',
    });
    expect(trackRows[0].geometry).toEqual({
      type: 'LineString',
      coordinates: [[36.6, 35.9], [36.7, 35.95]],
    });
  });
});
