import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet.heat';
import 'leaflet-polylinedecorator';
import {
  CircleMarker,
  GeoJSON,
  LayerGroup,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import { AnimatePresence, motion } from 'motion/react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Check,
  Clock,
  Compass,
  Copy,
  Crosshair,
  ExternalLink,
  Flame,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Route as RouteIcon,
  Search,
  Star,
  Sun,
  Tag,
  Target,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useMapGeoJson } from '@/features/gis/hooks/useGisData';
import { useUiStore, type BasemapMode } from '@/stores/uiStore';
import { Badge, Button, Skeleton, StatusBadge } from '@/components/ui/primitives';
import {
  buildEventMapLabel,
  buildTargetMapLabel,
  buildTrackMapLabel,
  cn,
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

type SelectedItem =
  | { kind: 'target'; item: TargetRecord }
  | { kind: 'event'; item: EventRecord }
  | { kind: 'track'; item: TrackRecord };

type SearchHit =
  | { kind: 'target'; id: string; title: string; subtitle: string; date?: string | null; item: TargetRecord }
  | { kind: 'event'; id: string; title: string; subtitle: string; date?: string | null; item: EventRecord }
  | { kind: 'track'; id: string; title: string; subtitle: string; date?: string | null; item: TrackRecord };

function statusColor(status?: string) {
  switch (status) {
    case 'نشط':
      return '#dc2626';
    case 'خامل':
      return '#d97706';
    case 'معتقل':
      return '#1d4ed8';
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
  return '#dc2626';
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

function safeHtml(str: string) {
  return str.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
}

function makePillIcon(html: string, variant: 'target' | 'event' | 'receipt' | 'track') {
  return L.divIcon({
    className: 'gis-pill-icon',
    html: `<div class="gis-pill gis-pill-${variant}">${html}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 22],
  });
}

function ZoomWatcher({ onZoom }: { onZoom: (z: number) => void }) {
  const map = useMapEvents({
    zoomend: () => onZoom(map.getZoom()),
  });
  useEffect(() => {
    onZoom(map.getZoom());
  }, [map, onZoom]);
  return null;
}

function MapController({
  mapRef,
}: {
  mapRef: React.MutableRefObject<L.Map | null>;
}) {
  const map = useMap();
  useEffect(() => {
    mapRef.current = map;
  }, [map, mapRef]);
  return null;
}

function HeatmapLayer({
  points,
  gradient,
}: {
  points: Array<[number, number, number]>;
  gradient: Record<number, string>;
}) {
  const map = useMap();
  useEffect(() => {
    const heatFn = (L as unknown as { heatLayer?: (pts: Array<[number, number, number]>, opts: unknown) => L.Layer }).heatLayer;
    if (!heatFn || points.length === 0) return;
    const layer = heatFn(points, { radius: 24, blur: 18, maxZoom: 14, gradient });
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
    const decFn = (L as unknown as { polylineDecorator?: (p: L.Polyline, o: unknown) => L.Layer }).polylineDecorator;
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
              offset: '28%',
              repeat: '48%',
              symbol: symObj.arrowHead({
                pixelSize: 8,
                polygon: true,
                pathOptions: { stroke: false, fillOpacity: 0.92, color: col },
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

const BASEMAPS: Array<{ id: BasemapMode; label: string; desc: string; swatch: string }> = [
  { id: 'osm', label: 'خريطة', desc: 'OpenStreetMap', swatch: 'from-emerald-100 via-sky-100 to-amber-100' },
  { id: 'satellite', label: 'قمر صناعي', desc: 'Esri Imagery', swatch: 'from-emerald-900 via-stone-700 to-slate-900' },
  { id: 'atlas', label: 'أطلس عربي', desc: 'محافظات سوريا', swatch: 'from-lime-100 via-rose-100 to-amber-100' },
  { id: 'dark', label: 'داكن', desc: 'Carto Dark', swatch: 'from-slate-800 via-slate-900 to-zinc-950' },
];

export function InteractiveMapPage() {
  const ui = useUiStore();
  const { user, logout } = useAuth();
  const mapRef = useRef<L.Map | null>(null);

  const [zoom, setZoom] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [onlyReceipts, setOnlyReceipts] = useState(false);

  const [selected, setSelected] = useState<SelectedItem | null>(null);
  const [focusedPerson, setFocusedPerson] = useState<TargetRecord | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);

  const [dateLimit, setDateLimit] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);

  const { data, isLoading, error } = useMapGeoJson();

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

  // Fast target lookup by code/name for cross-linking inside Event & Track cards
  const targetByCode = useMemo(() => {
    const m = new Map<string, TargetRecord>();
    for (const t of data?.targets ?? []) {
      m.set(t.code.trim(), t);
    }
    return m;
  }, [data]);

  const targetById = useMemo(() => {
    const m = new Map<number, TargetRecord>();
    for (const t of data?.targets ?? []) {
      m.set(t.person_id, t);
    }
    return m;
  }, [data]);

  // Live instant Google-Maps-style autocomplete search
  const searchResults = useMemo<SearchHit[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !data) return [];
    const hits: SearchHit[] = [];

    for (const t of data.targets) {
      if (
        t.code.toLowerCase().includes(q) ||
        (t.full_name || '').toLowerCase().includes(q) ||
        (t.affiliated_cell || '').toLowerCase().includes(q) ||
        (t.district || '').toLowerCase().includes(q) ||
        String(t.person_id) === q
      ) {
        hits.push({
          kind: 'target',
          id: `t-${t.person_id}`,
          title: t.full_name || t.code,
          subtitle: `موقع · ${t.target_status} · ${t.district || t.governorate_residence || 'إدلب'}`,
          date: t.last_activity_date,
          item: t,
        });
      }
      if (hits.length >= 16) break;
    }

    for (const e of data.events) {
      if (
        e.event_title.toLowerCase().includes(q) ||
        (e.participants_summary || '').toLowerCase().includes(q) ||
        (e.district || '').toLowerCase().includes(q) ||
        e.event_date.includes(q) ||
        String(e.event_id) === q
      ) {
        hits.push({
          kind: 'event',
          id: `e-${e.event_id}-${e.fid ?? ''}`,
          title: e.event_title,
          subtitle: `حدث #${e.event_id} · ${e.event_type} · ${e.district || e.village || ''}`,
          date: e.event_date,
          item: e,
        });
      }
      if (hits.length >= 28) break;
    }

    for (const tr of data.tracks) {
      if (
        (tr.driver_name || '').toLowerCase().includes(q) ||
        (tr.starting_point || '').toLowerCase().includes(q) ||
        (tr.arrival_point || '').toLowerCase().includes(q) ||
        tr.track_date.includes(q) ||
        String(tr.track_id) === q
      ) {
        hits.push({
          kind: 'track',
          id: `tr-${tr.track_id}`,
          title: `مسار #${tr.track_id}: ${tr.driver_name || 'غير محدد'} (${Math.round(tr.calc_length_km)} كم)`,
          subtitle: `${tr.starting_point || '—'} ← ${tr.arrival_point || '—'}`,
          date: tr.track_date,
          item: tr,
        });
      }
      if (hits.length >= 36) break;
    }

    return hits.slice(0, 12);
  }, [searchQuery, data]);

  // Filtered visible features (respecting Focus Person Mode + Timeline + Chips!)
  const visibleTargets = useMemo(() => {
    if (!data) return [];
    if (focusedPerson) return [focusedPerson];
    return data.targets;
  }, [data, focusedPerson]);

  const visibleEvents = useMemo(() => {
    if (!data) return [];
    let list = data.events;
    if (onlyReceipts) list = list.filter((e) => e.event_type === 'استلام');
    if (focusedPerson) {
      list = list.filter((e) =>
        (e.participants_summary || '').includes(focusedPerson.code),
      );
    }
    if (activeDateLimit) {
      list = list.filter((e) => !e.event_date || e.event_date <= activeDateLimit);
    }
    return list;
  }, [data, onlyReceipts, focusedPerson, activeDateLimit]);

  const visibleTracks = useMemo(() => {
    if (!data) return [];
    let list = data.tracks;
    if (focusedPerson) {
      list = list.filter((tr) => tr.driver_person_id === focusedPerson.person_id);
    }
    if (activeDateLimit) {
      list = list.filter((t) => !t.track_date || t.track_date <= activeDateLimit);
    }
    return list;
  }, [data, focusedPerson, activeDateLimit]);

  const flyToPoint = useCallback((lat: number, lng: number, targetZoom = 13) => {
    mapRef.current?.flyTo([lat, lng], Math.max(mapRef.current.getZoom(), targetZoom), {
      duration: 0.75,
    });
  }, []);

  const flyToTrack = useCallback((tr: TrackRecord) => {
    const lines = toLatLngLines(tr.geometry);
    const allPts = lines.flat();
    if (allPts.length >= 2) {
      mapRef.current?.fitBounds(L.latLngBounds(allPts), { padding: [80, 80], maxZoom: 13 });
    }
  }, []);

  const handleSelectHit = (hit: SearchHit) => {
    setSearchOpen(false);
    setSearchQuery(hit.title);
    if (hit.kind === 'target') {
      setSelected({ kind: 'target', item: hit.item });
      flyToPoint(hit.item.geom_lat, hit.item.geom_lng, 13);
    } else if (hit.kind === 'event') {
      setSelected({ kind: 'event', item: hit.item });
      flyToPoint(hit.item.geom_lat, hit.item.geom_lng, 13);
    } else {
      setSelected({ kind: 'track', item: hit.item });
      flyToTrack(hit.item);
    }
  };

  const handleCopyCoords = (lat: number, lng: number) => {
    void navigator.clipboard.writeText(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
    setCopiedCoords(true);
    toast.success('تم نسخ الإحداثيات');
    setTimeout(() => setCopiedCoords(false), 1800);
  };

  const selectedPersonEvents = useMemo(() => {
    if (!selected || selected.kind !== 'target' || !data) return [];
    return data.events
      .filter((e) => (e.participants_summary || '').includes(selected.item.code))
      .sort((a, b) => (b.event_date || '').localeCompare(a.event_date || ''));
  }, [selected, data]);

  const selectedPersonTracks = useMemo(() => {
    if (!selected || selected.kind !== 'target' || !data) return [];
    return data.tracks
      .filter((tr) => tr.driver_person_id === selected.item.person_id)
      .sort((a, b) => (b.track_date || '').localeCompare(a.track_date || ''));
  }, [selected, data]);

  const targetHeatPoints = useMemo<Array<[number, number, number]>>(
    () => visibleTargets.map((t) => [t.geom_lat, t.geom_lng, Math.min(1, 0.35 + (t.actual_total_links || 0) * 0.05)]),
    [visibleTargets],
  );
  const eventHeatPoints = useMemo<Array<[number, number, number]>>(
    () => visibleEvents.map((e) => [e.geom_lat, e.geom_lng, e.event_type === 'استلام' ? 1 : 0.6]),
    [visibleEvents],
  );

  // Smart label thresholds (Google Maps feel — clean when zoomed out, full labels when zoomed in!)
  const showAllTargetLabels = ui.showTargetLabels && (focusedPerson !== null || zoom >= 12);
  const showTopTargetLabels = ui.showTargetLabels && !showAllTargetLabels && zoom >= 10;
  const showAllEventLabels = ui.showEventLabels && (focusedPerson !== null || onlyReceipts || zoom >= 11);
  const showKeyEventLabels = ui.showEventLabels && !showAllEventLabels && zoom >= 9;
  const showSomeTrackLabels = ui.showTrackLabels && (focusedPerson !== null || zoom >= 10);

  if (isLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-100 dark:bg-slate-950">
        <div className="w-80 space-y-3 text-center">
          <Skeleton className="mx-auto h-10 w-10 rounded-full" />
          <Skeleton className="h-5 w-48 mx-auto" />
          <p className="text-xs text-slate-500">جاري تحميل الخريطة التفاعلية...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
        <div className="max-w-sm rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-lg dark:border-rose-900 dark:bg-slate-900">
          <p className="font-bold text-rose-600">تعذر تحميل بيانات الخريطة</p>
          <p className="mt-1 text-xs text-slate-500">تأكد من تشغيل الخادم الخلفي على المنفذ 3000.</p>
          <Button className="mt-4" onClick={() => window.location.reload()}>
            إعادة المحاولة
          </Button>
        </div>
      </div>
    );
  }

  const dateIndex = Math.max(0, sortedDates.indexOf(activeDateLimit));

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-200 dark:bg-slate-950">
      {/* 100% FULL-SCREEN MAP */}
      <MapContainer
        center={[36.12, 36.68]}
        zoom={10}
        zoomControl={false}
        className="h-full w-full z-0"
        style={{ background: ui.basemap === 'atlas' ? '#cce0ee' : undefined }}
      >
        <MapController mapRef={mapRef} />
        <ZoomWatcher onZoom={setZoom} />

        {ui.basemap === 'osm' ? (
          <TileLayer
            attribution="&copy; OpenStreetMap"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
        ) : null}
        {ui.basemap === 'satellite' ? (
          <TileLayer
            attribution="&copy; Esri World Imagery"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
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
          <LayerGroup>
            <GeoJSON
              key="atlas-countries"
              data={{
                type: 'FeatureCollection',
                features: data.countries.map((c) => ({ type: 'Feature', properties: c, geometry: c.geometry })),
              } as unknown as GeoJSON.GeoJsonObject}
              style={(feat) => ({
                fillColor: feat?.properties?.is_syria === 1 ? '#fcfaf2' : '#f4f1e8',
                fillOpacity: 1,
                color: feat?.properties?.is_syria === 1 ? '#1e293b' : '#475569',
                weight: feat?.properties?.is_syria === 1 ? 2 : 1,
              })}
            />
            <GeoJSON
              key="atlas-govs"
              data={{
                type: 'FeatureCollection',
                features: data.governorates.map((g) => ({ type: 'Feature', properties: g, geometry: g.geometry })),
              } as unknown as GeoJSON.GeoJsonObject}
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
                    icon={L.divIcon({ className: 'gis-gov-label', html: g.name_ar, iconSize: [0, 0] })}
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
                    icon={L.divIcon({ className: 'gis-country-label', html: c.name_ar, iconSize: [0, 0] })}
                  />
                );
              })}
          </LayerGroup>
        ) : null}

        {/* Cell Zones */}
        {ui.showCellZones ? (
          <LayerGroup>
            <GeoJSON
              key="cell-zones"
              data={{
                type: 'FeatureCollection',
                features: data.cellZones.map((z) => ({ type: 'Feature', properties: z, geometry: z.geometry })),
              } as unknown as GeoJSON.GeoJsonObject}
              style={(feat) => {
                const col = CELL_COLORS[feat?.properties?.cell_name] || '#475569';
                return { fillColor: col, fillOpacity: 0.16, color: col, weight: 2, dashArray: '6 5' };
              }}
            />
            {data.cellZones.map((z) => {
              const pos = polygonCenter(z.geometry);
              if (!pos) return null;
              return (
                <Marker
                  key={`cz-${z.cell_name}`}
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
          </LayerGroup>
        ) : null}

        {/* Heatmaps */}
        {ui.showTargetHeat ? (
          <HeatmapLayer
            points={targetHeatPoints}
            gradient={{ 0.2: '#453b52', 0.5: '#dc2626', 0.8: '#f59e0b', 1: '#fef08a' }}
          />
        ) : null}
        {ui.showEventHeat ? (
          <HeatmapLayer
            points={eventHeatPoints}
            gradient={{ 0.25: '#06b6d4', 0.55: '#6366f1', 0.8: '#c026d3', 1: '#fde047' }}
          />
        ) : null}

        {/* Tracks */}
        {ui.showTracks ? (
          <LayerGroup>
            {visibleTracks.map((tr) => {
              const lines = toLatLngLines(tr.geometry);
              const isSelected = selected?.kind === 'track' && selected.item.track_id === tr.track_id;
              const col = isSelected ? '#2563eb' : trackColor(tr.calc_length_km);
              const midLine = lines[0];
              const midPt = midLine && midLine.length > 0 ? midLine[Math.floor(midLine.length / 2)] : null;
              const shouldLabel =
                isSelected || (showSomeTrackLabels && (focusedPerson !== null || tr.calc_length_km >= (zoom >= 12 ? 5 : 25)));
              const lbl = buildTrackMapLabel(
                tr.track_id,
                tr.driver_name,
                tr.calc_length_km,
                ui.showDatesInLabels ? tr.track_date : null,
              );
              return (
                <LayerGroup key={`tr-${tr.track_id}`}>
                  <Polyline
                    positions={lines}
                    pathOptions={{
                      color: col,
                      weight: isSelected ? 6 : tr.calc_length_km > 100 ? 3.5 : 2.6,
                      opacity: isSelected ? 1 : 0.86,
                    }}
                    eventHandlers={{
                      click: () => setSelected({ kind: 'track', item: tr }),
                    }}
                  />
                  {shouldLabel && midPt ? (
                    <Marker
                      position={midPt}
                      icon={makePillIcon(safeHtml(lbl), 'track')}
                      eventHandlers={{
                        click: () => setSelected({ kind: 'track', item: tr }),
                      }}
                    />
                  ) : null}
                </LayerGroup>
              );
            })}
            {ui.showTrackArrows ? <TrackArrowsLayer tracks={visibleTracks} /> : null}
          </LayerGroup>
        ) : null}

        {/* Targets */}
        {ui.showTargets ? (
          <LayerGroup>
            {visibleTargets.map((t) => {
              const isSelected = selected?.kind === 'target' && selected.item.person_id === t.person_id;
              const isFocused = focusedPerson?.person_id === t.person_id;
              const radius = isSelected || isFocused ? 10 : Math.min(9.5, 4.8 + Math.sqrt(t.actual_total_links || 0) * 1.0);
              const shouldLabel =
                isSelected ||
                isFocused ||
                showAllTargetLabels ||
                (showTopTargetLabels && t.actual_total_links >= 8);
              const lbl = buildTargetMapLabel(t.code, ui.showDatesInLabels ? t.last_activity_date : null);
              return (
                <LayerGroup key={`tg-${t.person_id}`}>
                  {isSelected || isFocused ? (
                    <CircleMarker
                      center={[t.geom_lat, t.geom_lng]}
                      radius={16}
                      pathOptions={{ fillColor: '#f59e0b', fillOpacity: 0.25, color: '#b45309', weight: 2.5 }}
                    />
                  ) : null}
                  <CircleMarker
                    center={[t.geom_lat, t.geom_lng]}
                    radius={radius}
                    pathOptions={{
                      fillColor: statusColor(t.target_status),
                      fillOpacity: 0.95,
                      color: '#ffffff',
                      weight: isSelected ? 3 : 1.6,
                    }}
                    eventHandlers={{
                      click: () => {
                        setSelected({ kind: 'target', item: t });
                        flyToPoint(t.geom_lat, t.geom_lng, 12);
                      },
                    }}
                  />
                  {shouldLabel ? (
                    <Marker
                      position={[t.geom_lat, t.geom_lng]}
                      icon={makePillIcon(safeHtml(lbl), 'target')}
                      eventHandlers={{
                        click: () => setSelected({ kind: 'target', item: t }),
                      }}
                    />
                  ) : null}
                </LayerGroup>
              );
            })}
          </LayerGroup>
        ) : null}

        {/* Events */}
        {ui.showEvents ? (
          <LayerGroup>
            {visibleEvents.map((e, idx) => {
              const isReceipt = e.event_type === 'استلام';
              const isSelected = selected?.kind === 'event' && selected.item.event_id === e.event_id;
              const shouldLabel =
                isSelected ||
                isReceipt ||
                showAllEventLabels ||
                (showKeyEventLabels && e.linked_persons_count >= 4);
              const lbl = buildEventMapLabel(e.event_label, ui.showDatesInLabels ? e.event_date : null);
              return (
                <LayerGroup key={`ev-${e.event_id}-${idx}`}>
                  <CircleMarker
                    center={[e.geom_lat, e.geom_lng]}
                    radius={isSelected ? 11 : isReceipt ? 9 : 6}
                    pathOptions={{
                      fillColor: isReceipt ? '#eab308' : '#7c3aed',
                      fillOpacity: 0.95,
                      color: isReceipt ? '#78350f' : '#ffffff',
                      weight: isSelected ? 3 : 1.8,
                    }}
                    eventHandlers={{
                      click: () => {
                        setSelected({ kind: 'event', item: e });
                        flyToPoint(e.geom_lat, e.geom_lng, 12);
                      },
                    }}
                  />
                  {shouldLabel ? (
                    <Marker
                      position={[e.geom_lat, e.geom_lng]}
                      icon={makePillIcon(safeHtml(lbl), isReceipt ? 'receipt' : 'event')}
                      eventHandlers={{
                        click: () => setSelected({ kind: 'event', item: e }),
                      }}
                    />
                  ) : null}
                </LayerGroup>
              );
            })}
          </LayerGroup>
        ) : null}
      </MapContainer>

      {/* FLOATING TOP-RIGHT: Google-Maps-Style Search Bar + Filter Chips */}
      <div className="pointer-events-none fixed inset-x-3 top-3 z-[500] flex flex-col gap-2 sm:inset-x-auto sm:start-3 sm:max-w-[calc(100vw-2rem)]">
        <div className="pointer-events-auto flex flex-col gap-2 sm:flex-row sm:items-start">
          {/* Search Box */}
          <div className="relative w-full sm:w-[370px]">
            <div className="flex h-12 items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-3 shadow-lg backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="القائمة"
              >
                <Menu className="h-5 w-5" />
              </button>
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="ابحث عن موقع، حدث، لقاء، مسار، أو تاريخ..."
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchOpen(false);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <Search className="me-1 h-4 w-4 text-slate-400" />
              )}
            </div>

            {/* Instant Search Dropdown */}
            <AnimatePresence>
              {searchOpen && searchQuery.trim().length > 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="mt-2 max-h-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white/98 p-1.5 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/98"
                >
                  {searchResults.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">لا توجد نتائج مطابقة</div>
                  ) : (
                    searchResults.map((hit) => (
                      <button
                        key={hit.id}
                        type="button"
                        onClick={() => handleSelectHit(hit)}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-start transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <div
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                            hit.kind === 'target'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                              : hit.kind === 'event'
                                ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300'
                                : 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
                          )}
                        >
                          {hit.kind === 'target' ? (
                            <MapPin className="h-4 w-4" />
                          ) : hit.kind === 'event' ? (
                            <Calendar className="h-4 w-4" />
                          ) : (
                            <RouteIcon className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                            {hit.title}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">{hit.subtitle}</div>
                        </div>
                        {hit.date ? (
                          <span className="shrink-0 font-mono text-[10px] text-slate-400" dir="ltr">
                            {hit.date}
                          </span>
                        ) : null}
                      </button>
                    ))
                  )}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          {/* Google-Maps-Style Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 sm:pt-1.5">
            <button
              type="button"
              onClick={() => ui.toggleLayer('showTargets')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold shadow-md transition-all cursor-pointer',
                ui.showTargets
                  ? 'border-rose-700 bg-rose-600 text-white'
                  : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200',
              )}
            >
              <MapPin className="h-3.5 w-3.5" /> المواقع ({visibleTargets.length})
            </button>
            <button
              type="button"
              onClick={() => ui.toggleLayer('showEvents')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold shadow-md transition-all cursor-pointer',
                ui.showEvents
                  ? 'border-violet-700 bg-violet-600 text-white'
                  : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200',
              )}
            >
              <Calendar className="h-3.5 w-3.5" /> الأحداث ({visibleEvents.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyReceipts((p) => !p)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold shadow-md transition-all cursor-pointer',
                onlyReceipts
                  ? 'border-amber-600 bg-amber-500 text-slate-950'
                  : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200',
              )}
            >
              <Star className="h-3.5 w-3.5" /> استلام
            </button>
            <button
              type="button"
              onClick={() => ui.toggleLayer('showTracks')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold shadow-md transition-all cursor-pointer',
                ui.showTracks
                  ? 'border-sky-700 bg-sky-600 text-white'
                  : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200',
              )}
            >
              <RouteIcon className="h-3.5 w-3.5" /> المسارات ({visibleTracks.length})
            </button>
            <button
              type="button"
              onClick={() => ui.toggleLayer('showCellZones')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold shadow-md transition-all cursor-pointer',
                ui.showCellZones
                  ? 'border-slate-900 bg-slate-900 text-amber-400'
                  : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200',
              )}
            >
              <Layers className="h-3.5 w-3.5" /> الخلايا
            </button>
            <button
              type="button"
              onClick={() => ui.toggleLayer('showDatesInLabels')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold shadow-md transition-all cursor-pointer',
                ui.showDatesInLabels
                  ? 'border-emerald-700 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200',
              )}
            >
              <Clock className="h-3.5 w-3.5" /> التواريخ
            </button>
            {focusedPerson ? (
              <button
                type="button"
                onClick={() => setFocusedPerson(null)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-amber-500 bg-amber-400 px-3 text-xs font-extrabold text-slate-950 shadow-md cursor-pointer"
              >
                <X className="h-3.5 w-3.5" /> إلغاء تركيز: {focusedPerson.code}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* FLOATING DETAILS PANEL (Google-Maps-Style Place Card!) */}
      <AnimatePresence>
        {selected ? (
          <motion.aside
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            className="fixed bottom-4 start-3 top-[104px] z-[500] flex w-[calc(100vw-1.5rem)] max-w-[360px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/98 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/98 sm:top-[76px]"
          >
            {/* Header */}
            <div
              className={cn(
                'flex items-start justify-between gap-2 p-4 text-white',
                selected.kind === 'target'
                  ? 'bg-gradient-to-l from-rose-700 to-slate-900'
                  : selected.kind === 'event'
                    ? selected.item.event_type === 'استلام'
                      ? 'bg-gradient-to-l from-amber-600 to-slate-900'
                      : 'bg-gradient-to-l from-violet-700 to-slate-900'
                    : 'bg-gradient-to-l from-sky-700 to-slate-900',
              )}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-white/80">
                  {selected.kind === 'target'
                    ? `موقع / هدف #${selected.item.person_id}`
                    : selected.kind === 'event'
                      ? `حدث #${selected.item.event_id} · ${selected.item.event_type}`
                      : `مسار #${selected.item.track_id} · ${selected.item.calc_length_km} كم`}
                </div>
                <h2 className="mt-0.5 text-base font-extrabold leading-snug">
                  {selected.kind === 'target'
                    ? selected.item.full_name || selected.item.code
                    : selected.kind === 'event'
                      ? selected.item.event_title
                      : `${selected.item.driver_name || 'غير محدد'}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                aria-label="إغلاق البطاقة"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
              {selected.kind === 'target' ? (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={selected.item.target_status} />
                    <Badge tone="amber">{selected.item.actual_total_links} رابط</Badge>
                    <Badge tone="purple">{selected.item.actual_event_links} حدث</Badge>
                    <Badge tone="blue">{selected.item.actual_track_links} مسار</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <div><span className="text-slate-500">الدور:</span> <strong>{selected.item.role}</strong></div>
                    <div><span className="text-slate-500">الجنسية:</span> <strong>{selected.item.nationality || '—'}</strong></div>
                    <div><span className="text-slate-500">الخلية:</span> <strong>{selected.item.affiliated_cell || 'بدون خلية'}</strong></div>
                    <div><span className="text-slate-500">آخر نشاط:</span> <strong dir="ltr">{selected.item.last_activity_date || '—'}</strong></div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        setFocusedPerson(selected.item);
                        flyToPoint(selected.item.geom_lat, selected.item.geom_lng, 11);
                        toast.success(`تم التركيز على شبكة: ${selected.item.code}`);
                      }}
                    >
                      <Crosshair className="h-3.5 w-3.5" /> اعرض شبكته فقط
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCopyCoords(selected.item.geom_lat, selected.item.geom_lng)}
                    >
                      {copiedCoords ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    </Button>
                    <a
                      href={`https://www.google.com/maps?q=${selected.item.geom_lat},${selected.item.geom_lng}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Button size="sm" variant="outline" title="فتح في خرائط Google">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  </div>

                  <div>
                    <h3 className="mb-2 font-bold text-violet-700 dark:text-violet-400">
                      الأحداث المرتبطة ({selectedPersonEvents.length})
                    </h3>
                    {selectedPersonEvents.length === 0 ? (
                      <p className="text-slate-400">لا توجد أحداث مسجلة.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {selectedPersonEvents.map((ev, i) => (
                          <button
                            key={`${ev.event_id}-${i}`}
                            type="button"
                            onClick={() => {
                              setSelected({ kind: 'event', item: ev });
                              flyToPoint(ev.geom_lat, ev.geom_lng, 13);
                            }}
                            className="w-full rounded-lg border border-violet-100 bg-violet-50/70 p-2 text-start hover:bg-violet-100 dark:border-violet-900/40 dark:bg-violet-500/10 cursor-pointer"
                          >
                            <div className="font-bold">{ev.event_title}</div>
                            <div className="text-[11px] text-slate-500">
                              <span dir="ltr">{ev.event_date}</span> · {ev.district || ev.village || 'إدلب'}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-2 font-bold text-sky-700 dark:text-sky-400">
                      المسارات المرتبطة ({selectedPersonTracks.length})
                    </h3>
                    {selectedPersonTracks.length === 0 ? (
                      <p className="text-slate-400">لا توجد مسارات مسجلة.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {selectedPersonTracks.map((tr) => (
                          <button
                            key={tr.track_id}
                            type="button"
                            onClick={() => {
                              setSelected({ kind: 'track', item: tr });
                              flyToTrack(tr);
                            }}
                            className="w-full rounded-lg border border-sky-100 bg-sky-50/70 p-2 text-start hover:bg-sky-100 dark:border-sky-900/40 dark:bg-sky-500/10 cursor-pointer"
                          >
                            <div className="flex justify-between font-bold">
                              <span>مسار #{tr.track_id} ({tr.calc_length_km} كم)</span>
                              <span className="font-mono text-[10px] text-slate-500" dir="ltr">{tr.track_date}</span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {tr.starting_point || '—'} ← {tr.arrival_point || '—'}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <Link to={`/targets/${selected.item.person_id}`} className="block">
                    <Button variant="outline" size="sm" className="w-full">
                      فتح صفحة الطباعة والتفاصيل الكاملة
                    </Button>
                  </Link>
                </>
              ) : null}

              {selected.kind === 'event' ? (
                <>
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <div><span className="text-slate-500">التاريخ:</span> <strong dir="ltr">{selected.item.event_date}</strong></div>
                    <div><span className="text-slate-500">الدقة:</span> <strong>{selected.item.location_accuracy || '—'}</strong></div>
                    <div className="col-span-2">
                      <span className="text-slate-500">الموقع:</span>{' '}
                      <strong>
                        {[selected.item.governorate, selected.item.district, selected.item.sub_district, selected.item.village]
                          .filter(Boolean)
                          .join(' / ') || 'إدلب'}
                      </strong>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={() => handleCopyCoords(selected.item.geom_lat, selected.item.geom_lng)}
                    >
                      <Copy className="h-3.5 w-3.5" /> نسخ الإحداثية
                    </Button>
                    <a
                      href={`https://www.google.com/maps?q=${selected.item.geom_lat},${selected.item.geom_lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1"
                    >
                      <Button size="sm" variant="outline" className="w-full">
                        <ExternalLink className="h-3.5 w-3.5" /> Google Maps
                      </Button>
                    </a>
                  </div>

                  {selected.item.participants_summary ? (
                    <div>
                      <h3 className="mb-2 font-bold">المشاركون (انقر للانتقال إلى موقعه):</h3>
                      <div className="flex flex-wrap gap-1.5">
                        {selected.item.participants_summary.split('،').map((rawName) => {
                          const name = rawName.trim();
                          const match = targetByCode.get(name);
                          return match ? (
                            <button
                              key={name}
                              type="button"
                              onClick={() => {
                                setSelected({ kind: 'target', item: match });
                                flyToPoint(match.geom_lat, match.geom_lng, 13);
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 font-bold text-rose-800 hover:bg-rose-100 cursor-pointer"
                            >
                              <MapPin className="h-3 w-3" /> {name}
                            </button>
                          ) : (
                            <Badge key={name} tone="neutral">{name}</Badge>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {selected.item.qa_flag ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                      ⚠ {selected.item.qa_flag}
                    </div>
                  ) : null}
                </>
              ) : null}

              {selected.kind === 'track' ? (
                <>
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <div><span className="text-slate-500">التاريخ:</span> <strong dir="ltr">{selected.item.track_date}</strong></div>
                    <div><span className="text-slate-500">الوسيلة:</span> <strong>{selected.item.mode_transport || '—'}</strong></div>
                    <div className="col-span-2"><span className="text-slate-500">الانطلاق:</span> <strong>{selected.item.starting_point || '—'}</strong></div>
                    <div className="col-span-2"><span className="text-slate-500">الوصول:</span> <strong>{selected.item.arrival_point || '—'}</strong></div>
                    <div><span className="text-slate-500">المسافة:</span> <strong>{selected.item.calc_length_km} كم</strong></div>
                    <div><span className="text-slate-500">التصنيف:</span> <strong>{selected.item.length_category || '—'}</strong></div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Button size="sm" onClick={() => flyToTrack(selected.item)}>
                      <Compass className="h-3.5 w-3.5" /> تكبير على المسار كاملاً
                    </Button>
                    {selected.item.driver_person_id && targetById.get(selected.item.driver_person_id) ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const t = targetById.get(selected.item.driver_person_id!)!;
                          setSelected({ kind: 'target', item: t });
                          flyToPoint(t.geom_lat, t.geom_lng, 13);
                        }}
                      >
                        <Target className="h-3.5 w-3.5" /> الانتقال إلى موقع السائق: {selected.item.driver_name}
                      </Button>
                    ) : null}
                  </div>
                </>
              ) : null}
            </div>
          </motion.aside>
        ) : null}
      </AnimatePresence>

      {/* FLOATING SLIM BOTTOM-LEFT: Basemap Thumbnail Switcher (Google Maps Style!) */}
      <div className="fixed bottom-4 start-3 z-[450] flex items-end gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => setLayersOpen((o) => !o)}
            className="flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-xl border-2 border-white bg-slate-900/90 text-white shadow-xl transition-transform hover:scale-105 cursor-pointer"
          >
            <Layers className="h-5 w-5" />
            <span className="text-[10px] font-bold">الطبقات</span>
          </button>

          <AnimatePresence>
            {layersOpen ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="absolute bottom-20 start-0 w-72 rounded-2xl border border-slate-200 bg-white/98 p-3 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/98"
              >
                <div className="mb-2 text-xs font-extrabold">نوع الخريطة</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {BASEMAPS.map((bm) => (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => ui.setBasemap(bm.id)}
                      className={cn(
                        'flex flex-col items-center gap-1 rounded-lg border p-1 text-[10px] font-bold cursor-pointer',
                        ui.basemap === bm.id
                          ? 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700',
                      )}
                    >
                      <span className={`h-8 w-full rounded bg-gradient-to-br ${bm.swatch}`} />
                      <span>{bm.label}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-3 border-t border-slate-200 pt-2.5 dark:border-slate-700">
                  <div className="mb-1.5 text-xs font-extrabold">خيارات التسميات والتحليل</div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant={ui.showTargetLabels ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showTargetLabels')}>
                      <Tag className="h-3 w-3" /> مواقع
                    </Button>
                    <Button size="sm" variant={ui.showEventLabels ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showEventLabels')}>
                      <Tag className="h-3 w-3" /> أحداث
                    </Button>
                    <Button size="sm" variant={ui.showTrackLabels ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showTrackLabels')}>
                      <Tag className="h-3 w-3" /> مسارات
                    </Button>
                    <Button size="sm" variant={ui.showTargetHeat ? 'subtle' : 'outline'} onClick={() => ui.toggleLayer('showTargetHeat')}>
                      <Flame className="h-3 w-3" /> حرارة أهداف
                    </Button>
                    <Button size="sm" variant={ui.showEventHeat ? 'subtle' : 'outline'} onClick={() => ui.toggleLayer('showEventHeat')}>
                      <Flame className="h-3 w-3" /> حرارة أحداث
                    </Button>
                    <Button size="sm" variant={ui.showTrackArrows ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showTrackArrows')}>
                      أسهم المسار
                    </Button>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Collapsible Timeline Toggle Pill */}
        <button
          type="button"
          onClick={() => setTimelineOpen((o) => !o)}
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3.5 text-xs font-bold shadow-lg hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 cursor-pointer"
        >
          <Clock className="h-4 w-4 text-amber-500" />
          <span>الخط الزمني</span>
        </button>
      </div>

      {/* Collapsible Timeline Bar */}
      <AnimatePresence>
        {timelineOpen ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-4 left-1/2 z-[460] flex w-[92vw] max-w-xl -translate-x-1/2 items-center gap-2 rounded-full border border-slate-200 bg-white/98 px-4 py-2 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/98"
          >
            <Button size="sm" onClick={() => setIsPlaying((p) => !p)}>
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setIsPlaying(false);
                setDateLimit(sortedDates[sortedDates.length - 1] || '');
              }}
              title="عرض الكل"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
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
              {activeDateLimit}
            </Badge>
            <button type="button" onClick={() => setTimelineOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* FLOATING BOTTOM-RIGHT: Zoom & Reset Controls */}
      <div className="fixed bottom-4 end-3 z-[450] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white/95 shadow-md hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 cursor-pointer"
          aria-label="تكبير"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white/95 shadow-md hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 cursor-pointer"
          aria-label="تصغير"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.flyTo([36.12, 36.68], 10, { duration: 0.7 })}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white/95 shadow-md hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 cursor-pointer"
          title="التركيز على إدلب"
        >
          <Crosshair className="h-4 w-4 text-rose-600" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.flyTo([35.0, 38.5], 7, { duration: 0.8 })}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white/95 shadow-md hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 cursor-pointer"
          title="نظرة شاملة لسوريا"
        >
          <Compass className="h-4 w-4 text-sky-600" />
        </button>
      </div>

      {/* SLIDE-OUT MENU DRAWER (for Tables/Dashboard/Settings — keeps map uncluttered!) */}
      <AnimatePresence>
        {menuOpen ? (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuOpen(false)}
              className="fixed inset-0 z-[600] bg-slate-950/40 backdrop-blur-xs"
            />
            <motion.nav
              initial={{ x: ui.dir === 'rtl' ? 320 : -320 }}
              animate={{ x: 0 }}
              exit={{ x: ui.dir === 'rtl' ? 320 : -320 }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="fixed inset-y-0 start-0 z-[610] flex w-72 flex-col bg-white shadow-2xl dark:bg-slate-900"
            >
              <div className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-800">
                <div>
                  <div className="text-sm font-extrabold">خرائط QGIS PRO</div>
                  <div className="text-[11px] text-slate-500">تصفح تفاعلي للأحداث والمسارات والمواقع</div>
                </div>
                <button type="button" onClick={() => setMenuOpen(false)} className="rounded-full p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 space-y-1 p-3 text-sm font-semibold">
                <Link to="/dashboard" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <LayoutDashboard className="h-4 w-4" /> لوحة الإحصاءات
                </Link>
                <Link to="/targets" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Users className="h-4 w-4" /> جدول الأهداف والمواقع
                </Link>
                <Link to="/events" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Calendar className="h-4 w-4" /> جدول الأحداث واللقاءات
                </Link>
                <Link to="/tracks" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <RouteIcon className="h-4 w-4" /> جدول المسارات
                </Link>
                <Link to="/cells" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Layers className="h-4 w-4" /> الخلايا والنطاقات
                </Link>
              </div>
              <div className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-800">
                <Button variant="outline" size="sm" className="w-full" onClick={ui.toggleTheme}>
                  {ui.theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                  {ui.theme === 'light' ? 'الوضع الداكن' : 'الوضع الفاتح'}
                </Button>
                {user ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full text-rose-600"
                    onClick={async () => {
                      await logout();
                      setMenuOpen(false);
                      toast.success('تم تسجيل الخروج');
                    }}
                  >
                    <LogOut className="h-4 w-4" /> تسجيل الخروج ({user.name})
                  </Button>
                ) : null}
              </div>
            </motion.nav>
          </>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
