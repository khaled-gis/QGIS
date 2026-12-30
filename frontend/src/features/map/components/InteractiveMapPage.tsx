import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import 'leaflet.heat';
import 'leaflet-polylinedecorator';
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Flame,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Tag,
} from 'lucide-react';
import { useMapGeoJson } from '@/features/gis/hooks/useGisData';
import { useUiStore } from '@/stores/uiStore';
import { Badge, Button, Card, Select, Skeleton, StatusBadge } from '@/components/ui/primitives';
import {
  buildEventMapLabel,
  buildTargetMapLabel,
  buildTrackMapLabel,
} from '@/lib/utils';
import type { EventRecord, TargetRecord, TrackRecord } from '@/types/gis';

const GOV_PASTEL: Record<string, string> = {
  إدلب: '#e7ecc2',
  حلب: '#efcfd0',
  الرقة: '#f4e6b4',
  'دير الزور': '#f2ddb2',
  الحسكة: '#e0d0df',
  حماة: '#cde0c4',
  حمص: '#ecd2b6',
  'ريف دمشق': '#d3e0c2',
  دمشق: '#e7b3ae',
  درعا: '#f0d9bc',
  السويداء: '#e9e0b8',
  القنيطرة: '#e5cfc0',
  اللاذقية: '#e6c7cf',
  طرطوس: '#ddc2ce',
  UNDOF: '#e2e0d5',
};

const CELL_COLORS: Record<string, string> = {
  'خلية رشوان': '#9f1239',
  'خلية الأحمر': '#b45309',
  'خلية عباس': '#1e40af',
  'خلية سلقين': '#5b21b6',
  'خلية أبو الملح': '#0f766e',
  'خلية علولو': '#334155',
};

function statusColor(status?: string) {
  switch (status) {
    case 'نشط':
      return '#b91c1c';
    case 'خامل':
      return '#d97706';
    case 'معتقل':
      return '#1e3a8a';
    case 'متوقف':
      return '#0f766e';
    default:
      return '#64748b';
  }
}

function trackColor(km: number) {
  if (km < 5) return '#0891b2';
  if (km < 30) return '#0284c7';
  if (km <= 100) return '#d97706';
  return '#b91c1c';
}

function toLatLngLines(geometry: TrackRecord['geometry']): Array<Array<[number, number]>> {
  if (geometry.type === 'LineString') {
    return [geometry.coordinates.map(([lng, lat]) => [lat, lng])];
  }
  return geometry.coordinates.map((line) => line.map(([lng, lat]) => [lat, lng]));
}

function polygonCenter(geom: { type: string; coordinates: unknown }): [number, number] | null {
  try {
    const firstRing =
      geom.type === 'Polygon'
        ? (geom.coordinates as number[][][])[0]
        : (geom.coordinates as number[][][][])[0][0];
    if (!firstRing || firstRing.length === 0) return null;
    let sumLat = 0;
    let sumLng = 0;
    for (const [lng, lat] of firstRing) {
      sumLng += lng;
      sumLat += lat;
    }
    return [sumLat / firstRing.length, sumLng / firstRing.length];
  } catch {
    return null;
  }
}

function HeatmapLayer({ points, gradient }: { points: Array<[number, number, number]>; gradient: Record<number, string> }) {
  const map = useMap();
  useEffect(() => {
    const heatFn = (L as unknown as { heatLayer?: (pts: Array<[number, number, number]>, opts: unknown) => L.Layer }).heatLayer;
    if (!heatFn || points.length === 0) return;
    const layer = heatFn(points, { radius: 22, blur: 18, maxZoom: 14, gradient });
    layer.addTo(map);
    return () => {
      map.removeLayer(layer);
    };
  }, [map, points, gradient]);
  return null;
}

function TrackArrowsLayer({ tracks }: { tracks: TrackRecord[] }) {
  const map = useMap();
  useEffect(() => {
    const decFn = (L as unknown as { polylineDecorator?: (p: L.Polyline, o: unknown) => L.Layer; Symbol?: { arrowHead: (o: unknown) => unknown } }).polylineDecorator;
    const symObj = (L as unknown as { Symbol?: { arrowHead: (o: unknown) => unknown } }).Symbol;
    if (!decFn || !symObj) return;
    const group = L.layerGroup();
    for (const tr of tracks) {
      if (tr.calc_length_km < 5) continue;
      const lines = toLatLngLines(tr.geometry);
      const col = trackColor(tr.calc_length_km);
      for (const line of lines) {
        if (line.length < 2) continue;
        const dec = decFn(L.polyline(line), {
          patterns: [
            {
              offset: '25%',
              repeat: '45%',
              symbol: symObj.arrowHead({
                pixelSize: 8,
                polygon: true,
                pathOptions: { stroke: false, fillOpacity: 0.9, color: col },
              }),
            },
          ],
        });
        dec.addTo(group);
      }
    }
    group.addTo(map);
    return () => {
      map.removeLayer(group);
    };
  }, [map, tracks]);
  return null;
}

function makePillIcon(html: string, variant: 'target' | 'event' | 'receipt' | 'track') {
  return L.divIcon({
    className: 'gis-pill-icon',
    html: `<div class="gis-pill gis-pill-${variant}">${html}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 20],
  });
}

function safeHtml(str: string) {
  return str.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
}

export function InteractiveMapPage() {
  const ui = useUiStore();
  const [statusFilter, setStatusFilter] = useState('all');
  const [eventTypeFilter, setEventTypeFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState('all');
  const [dateLimit, setDateLimit] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState(false);

  const { data, isLoading, error } = useMapGeoJson({
    status: statusFilter !== 'all' ? statusFilter : undefined,
    eventType: eventTypeFilter !== 'all' ? eventTypeFilter : undefined,
    mode: modeFilter !== 'all' ? modeFilter : undefined,
  });

  const sortedDates = useMemo(() => {
    if (!data) return [];
    const s = new Set<string>();
    data.events.forEach((e) => e.event_date && s.add(e.event_date));
    data.tracks.forEach((t) => t.track_date && s.add(t.track_date));
    return Array.from(s).sort();
  }, [data]);

  const activeDateLimit = dateLimit || sortedDates[sortedDates.length - 1] || '';

  useEffect(() => {
    if (!isPlaying || sortedDates.length === 0) return;
    const timer = window.setInterval(() => {
      setDateLimit((prev) => {
        const idx = sortedDates.indexOf(prev || sortedDates[0]);
        if (idx >= sortedDates.length - 1) {
          setIsPlaying(false);
          return sortedDates[sortedDates.length - 1];
        }
        return sortedDates[idx + 1];
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [isPlaying, sortedDates]);

  const visibleEvents: EventRecord[] = useMemo(() => {
    if (!data) return [];
    if (!activeDateLimit) return data.events;
    return data.events.filter((e) => !e.event_date || e.event_date <= activeDateLimit);
  }, [data, activeDateLimit]);

  const visibleTracks: TrackRecord[] = useMemo(() => {
    if (!data) return [];
    if (!activeDateLimit) return data.tracks;
    return data.tracks.filter((t) => !t.track_date || t.track_date <= activeDateLimit);
  }, [data, activeDateLimit]);

  const visibleTargets: TargetRecord[] = data?.targets ?? [];

  if (isLoading) {
    return <Skeleton className="h-[calc(100vh-8rem)] w-full" />;
  }

  if (error || !data) {
    return <Card className="p-8 text-center text-rose-600">تعذر تحميل بيانات الخريطة.</Card>;
  }

  const targetHeatPoints: Array<[number, number, number]> = visibleTargets.map((t) => [
    t.geom_lat,
    t.geom_lng,
    Math.min(1, 0.35 + (t.actual_total_links || 0) * 0.05),
  ]);
  const eventHeatPoints: Array<[number, number, number]> = visibleEvents.map((e) => [
    e.geom_lat,
    e.geom_lng,
    e.event_type === 'استلام' ? 1 : Math.min(1, 0.35 + (e.linked_persons_count || 1) * 0.12),
  ]);

  const dateIndex = Math.max(0, sortedDates.indexOf(activeDateLimit));

  return (
    <div className="flex h-[calc(100vh-7.25rem)] flex-col gap-3">
      {/* Top Toolbar */}
      <Card className="no-print flex flex-wrap items-center justify-between gap-2 p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={ui.basemap} onChange={(e) => ui.setBasemap(e.target.value as 'atlas' | 'osm' | 'dark')}>
            <option value="atlas">أطلس سوريا الكلاسيكي (عربي)</option>
            <option value="osm">OpenStreetMap</option>
            <option value="dark">خريطة داكنة</option>
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">كل حالات الأهداف</option>
            <option value="نشط">نشط</option>
            <option value="خامل">خامل</option>
            <option value="مفقود">مفقود</option>
            <option value="معتقل">معتقل</option>
          </Select>
          <Select value={eventTypeFilter} onChange={(e) => setEventTypeFilter(e.target.value)}>
            <option value="all">كل أنواع الأحداث</option>
            <option value="لقاء">لقاء</option>
            <option value="استلام">استلام</option>
          </Select>
          <Select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
            <option value="all">كل وسائل النقل</option>
            <option value="سيارة">سيارة</option>
            <option value="دراجة نارية">دراجة نارية</option>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant={ui.showTargets ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showTargets')}>
            الأهداف ({visibleTargets.length})
          </Button>
          <Button size="sm" variant={ui.showEvents ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showEvents')}>
            الأحداث ({visibleEvents.length})
          </Button>
          <Button size="sm" variant={ui.showTracks ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showTracks')}>
            المسارات ({visibleTracks.length})
          </Button>
          <Button size="sm" variant={ui.showCellZones ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showCellZones')}>
            <Layers className="h-3.5 w-3.5" /> الخلايا
          </Button>
          <Button size="sm" variant={ui.showTargetHeat ? 'subtle' : 'outline'} onClick={() => ui.toggleLayer('showTargetHeat')}>
            <Flame className="h-3.5 w-3.5" /> حرارة أهداف
          </Button>
          <Button size="sm" variant={ui.showEventHeat ? 'subtle' : 'outline'} onClick={() => ui.toggleLayer('showEventHeat')}>
            <Flame className="h-3.5 w-3.5" /> حرارة أحداث
          </Button>
          <Button size="sm" variant={ui.showTargetLabels ? 'subtle' : 'outline'} onClick={() => ui.toggleLayer('showTargetLabels')}>
            <Tag className="h-3.5 w-3.5" /> أسماء المواقع
          </Button>
          <Button size="sm" variant={ui.showEventLabels ? 'subtle' : 'outline'} onClick={() => ui.toggleLayer('showEventLabels')}>
            <Tag className="h-3.5 w-3.5" /> أسماء الأحداث
          </Button>
          <Button size="sm" variant={ui.showTrackLabels ? 'subtle' : 'outline'} onClick={() => ui.toggleLayer('showTrackLabels')}>
            <Tag className="h-3.5 w-3.5" /> أسماء المسارات
          </Button>
          <Button size="sm" variant={ui.showDatesInLabels ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showDatesInLabels')}>
            <Calendar className="h-3.5 w-3.5" /> التواريخ
          </Button>
        </div>
      </Card>

      {/* Map Canvas */}
      <div className="relative min-h-[420px] flex-1 overflow-hidden rounded-xl border-2 border-slate-800 shadow-lg">
        <MapContainer
          center={[36.08, 36.68]}
          zoom={10}
          className="h-full w-full"
          style={{ background: ui.basemap === 'atlas' ? '#cce0ee' : undefined }}
        >
          {ui.basemap === 'osm' ? (
            <TileLayer
              attribution="&copy; OpenStreetMap"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          ) : null}
          {ui.basemap === 'dark' ? (
            <TileLayer
              attribution="&copy; CARTO"
              url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
            />
          ) : null}

          {/* Classic Arabic Atlas Vectors */}
          {ui.basemap === 'atlas' ? (
            <>
              <GeoJSON
                key="countries"
                data={
                  {
                    type: 'FeatureCollection',
                    features: data.countries.map((c) => ({
                      type: 'Feature',
                      properties: c,
                      geometry: c.geometry,
                    })),
                  } as unknown as GeoJSON.GeoJsonObject
                }
                style={(feat) => {
                  const isSyr = feat?.properties?.is_syria === 1;
                  return {
                    fillColor: isSyr ? '#fcfaf2' : '#f4f1e8',
                    fillOpacity: 1,
                    color: isSyr ? '#1e293b' : '#475569',
                    weight: isSyr ? 2 : 1,
                  };
                }}
              />
              <GeoJSON
                key="governorates"
                data={
                  {
                    type: 'FeatureCollection',
                    features: data.governorates.map((g) => ({
                      type: 'Feature',
                      properties: g,
                      geometry: g.geometry,
                    })),
                  } as unknown as GeoJSON.GeoJsonObject
                }
                style={(feat) => ({
                  fillColor: GOV_PASTEL[feat?.properties?.name_ar] || '#e5e7eb',
                  fillOpacity: 0.92,
                  color: '#64748b',
                  weight: 1,
                })}
              />
              {data.governorates
                .filter((g) => g.name_ar !== 'UNDOF')
                .map((g) => {
                  const pos = polygonCenter(g.geometry);
                  if (!pos) return null;
                  return (
                    <Marker
                      key={`gl-${g.name_en}`}
                      position={pos}
                      interactive={false}
                      icon={L.divIcon({
                        className: 'gis-gov-label',
                        html: g.name_ar,
                        iconSize: [0, 0],
                      })}
                    />
                  );
                })}
              {data.countries
                .filter((c) => !c.is_syria && ['TUR', 'IRQ', 'JOR', 'LBN', 'PSE', 'CYP'].includes(c.iso_a3))
                .map((c) => {
                  const pos = polygonCenter(c.geometry);
                  if (!pos) return null;
                  return (
                    <Marker
                      key={`cl-${c.iso_a3}`}
                      position={pos}
                      interactive={false}
                      icon={L.divIcon({
                        className: 'gis-country-label',
                        html: c.name_ar,
                        iconSize: [0, 0],
                      })}
                    />
                  );
                })}
            </>
          ) : null}

          {/* Cell Zones */}
          {ui.showCellZones ? (
            <>
              <GeoJSON
                key="cell-zones"
                data={
                  {
                    type: 'FeatureCollection',
                    features: data.cellZones.map((z) => ({
                      type: 'Feature',
                      properties: z,
                      geometry: z.geometry,
                    })),
                  } as unknown as GeoJSON.GeoJsonObject
                }
                style={(feat) => {
                  const col = CELL_COLORS[feat?.properties?.cell_name] || '#475569';
                  return {
                    fillColor: col,
                    fillOpacity: 0.16,
                    color: col,
                    weight: 2,
                    dashArray: '6 5',
                  };
                }}
              />
              {data.cellZones.map((z) => {
                const pos = polygonCenter(z.geometry);
                if (!pos) return null;
                return (
                  <Marker
                    key={`czl-${z.cell_name}`}
                    position={pos}
                    interactive={false}
                    icon={L.divIcon({
                      className: 'gis-pill-icon',
                      html: `<div class="gis-cell-label">${safeHtml(z.zone_label)}</div>`,
                      iconSize: [0, 0],
                    })}
                  />
                );
              })}
            </>
          ) : null}

          {/* Heatmaps */}
          {ui.showTargetHeat ? (
            <HeatmapLayer
              points={targetHeatPoints}
              gradient={{ 0.2: '#453b52', 0.5: '#b91c1c', 0.8: '#f59e0b', 1: '#fef08a' }}
            />
          ) : null}
          {ui.showEventHeat ? (
            <HeatmapLayer
              points={eventHeatPoints}
              gradient={{ 0.25: '#06b6d4', 0.55: '#6366f1', 0.8: '#c026d3', 1: '#fde047' }}
            />
          ) : null}

          {/* Tracks */}
          {ui.showTracks
            ? visibleTracks.map((tr) => {
                const lines = toLatLngLines(tr.geometry);
                const col = trackColor(tr.calc_length_km);
                const midLine = lines[0];
                const midPt = midLine && midLine.length > 0 ? midLine[Math.floor(midLine.length / 2)] : null;
                const lbl = buildTrackMapLabel(
                  tr.track_id,
                  tr.driver_name,
                  tr.calc_length_km,
                  ui.showDatesInLabels ? tr.track_date : null,
                );
                return (
                  <span key={`tr-${tr.track_id}`}>
                    <Polyline
                      positions={lines}
                      pathOptions={{ color: col, weight: tr.calc_length_km > 100 ? 3.5 : 2.5, opacity: 0.88 }}
                    >
                      <Popup>
                        <div dir="rtl" className="min-w-[200px] space-y-1 text-xs">
                          <div className="font-extrabold text-sky-700">
                            مسار #{tr.track_id} — {tr.driver_name || 'غير محدد'}
                          </div>
                          <div>التاريخ: <strong dir="ltr">{tr.track_date}</strong></div>
                          <div>من: {tr.starting_point || '—'} ← إلى: {tr.arrival_point || '—'}</div>
                          <div>الوسيلة: {tr.mode_transport || '—'} · الطول: <strong>{tr.calc_length_km} كم</strong></div>
                        </div>
                      </Popup>
                    </Polyline>
                    {ui.showTrackLabels && midPt && tr.calc_length_km >= 10 ? (
                      <Marker
                        position={midPt}
                        icon={makePillIcon(safeHtml(lbl), 'track')}
                      />
                    ) : null}
                  </span>
                );
              })
            : null}

          {ui.showTracks && ui.showTrackArrows ? <TrackArrowsLayer tracks={visibleTracks} /> : null}

          {/* Targets */}
          {ui.showTargets
            ? visibleTargets.map((t) => {
                const radius = Math.min(11, 5 + Math.sqrt(t.actual_total_links || 0) * 1.1);
                const lbl = buildTargetMapLabel(
                  t.code,
                  ui.showDatesInLabels ? t.last_activity_date : null,
                );
                return (
                  <span key={`tg-${t.person_id}`}>
                    <CircleMarker
                      center={[t.geom_lat, t.geom_lng]}
                      radius={radius}
                      pathOptions={{
                        fillColor: statusColor(t.target_status),
                        fillOpacity: 0.92,
                        color: '#ffffff',
                        weight: 1.5,
                      }}
                    >
                      <Popup>
                        <div dir="rtl" className="min-w-[220px] space-y-1.5 text-xs">
                          <div className="text-sm font-extrabold text-rose-700">{t.full_name || t.code}</div>
                          <div className="flex items-center gap-1.5">
                            <StatusBadge status={t.target_status} />
                            <Badge tone="amber">{t.actual_total_links} رابط</Badge>
                          </div>
                          <div>الدور: <strong>{t.role}</strong> · الجنسية: {t.nationality || '—'}</div>
                          <div>الخلية: {t.affiliated_cell || 'بدون خلية'}</div>
                          <div>آخر نشاط: <strong dir="ltr">{t.last_activity_date || '—'}</strong></div>
                          <Link
                            to={`/targets/${t.person_id}`}
                            className="mt-1 inline-block font-bold text-sky-700 hover:underline"
                          >
                            فتح ملف الهدف الكامل ←
                          </Link>
                        </div>
                      </Popup>
                    </CircleMarker>
                    {ui.showTargetLabels && (t.actual_total_links >= 2 || visibleTargets.length < 40) ? (
                      <Marker
                        position={[t.geom_lat, t.geom_lng]}
                        icon={makePillIcon(safeHtml(lbl), 'target')}
                      />
                    ) : null}
                  </span>
                );
              })
            : null}

          {/* Events */}
          {ui.showEvents
            ? visibleEvents.map((e, idx) => {
                const isReceipt = e.event_type === 'استلام';
                const lbl = buildEventMapLabel(
                  e.event_label,
                  ui.showDatesInLabels ? e.event_date : null,
                );
                return (
                  <span key={`ev-${e.event_id}-${idx}`}>
                    <CircleMarker
                      center={[e.geom_lat, e.geom_lng]}
                      radius={isReceipt ? 9 : 6}
                      pathOptions={{
                        fillColor: isReceipt ? '#eab308' : '#6d28d9',
                        fillOpacity: 0.95,
                        color: isReceipt ? '#78350f' : '#ffffff',
                        weight: 1.8,
                      }}
                    >
                      <Popup>
                        <div dir="rtl" className="min-w-[230px] space-y-1 text-xs">
                          <div className="font-extrabold text-violet-800">{e.event_title}</div>
                          <div>معرّف: <strong>#{e.event_id}</strong> · النوع: <strong>{e.event_type}</strong></div>
                          <div>التاريخ: <strong dir="ltr">{e.event_date}</strong></div>
                          <div>الموقع: {e.governorate || ''} / {e.district || ''} / {e.village || ''}</div>
                          <div>الدقة: {e.location_accuracy || '—'} · المشاركون: {e.linked_persons_count}</div>
                          {e.qa_flag ? (
                            <div className="rounded bg-rose-50 p-1.5 text-[10px] text-rose-700">⚠ {e.qa_flag}</div>
                          ) : null}
                        </div>
                      </Popup>
                    </CircleMarker>
                    {ui.showEventLabels && (isReceipt || e.linked_persons_count >= 3 || visibleEvents.length <= 50) ? (
                      <Marker
                        position={[e.geom_lat, e.geom_lng]}
                        icon={makePillIcon(safeHtml(lbl), isReceipt ? 'receipt' : 'event')}
                      />
                    ) : null}
                  </span>
                );
              })
            : null}
        </MapContainer>
      </div>

      {/* Interactive Timeline Player */}
      <Card className="no-print flex flex-wrap items-center gap-3 px-4 py-2.5">
        <Button size="sm" onClick={() => setIsPlaying((p) => !p)}>
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {isPlaying ? 'إيقاف' : 'تشغيل زمني'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setIsPlaying(false);
            setDateLimit(sortedDates[sortedDates.length - 1] || '');
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" /> عرض الكل
        </Button>
        <div className="flex min-w-[200px] flex-1 items-center gap-3">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300" dir="ltr">
            {sortedDates[0] || '—'}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, sortedDates.length - 1)}
            value={dateIndex}
            onChange={(e) => {
              setIsPlaying(false);
              setDateLimit(sortedDates[Number(e.target.value)] || '');
            }}
            className="flex-1 accent-amber-500"
          />
          <Badge tone="amber" dir="ltr">
            حتى {activeDateLimit || 'الكل'}
          </Badge>
        </div>
      </Card>
    </div>
  );
}
