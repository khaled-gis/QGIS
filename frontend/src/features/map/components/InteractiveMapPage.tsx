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
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import { AnimatePresence, motion } from 'motion/react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Crosshair,
  ExternalLink,
  Filter,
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
  Sparkles,
  Star,
  Sun,
  Tag,
  Target,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useMapGeoJson } from '@/features/gis/hooks/useGisData';
import {
  LabelDeclutterLayer,
  type DeclutterLabelItem,
} from '@/features/map/components/LabelDeclutterLayer';
import { useUiStore, type BasemapMode } from '@/stores/uiStore';
import { Badge, Button, Input, Select, Skeleton, StatusBadge } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import type { EventRecord, TargetRecord, TrackRecord } from '@/types/gis';

const GOV_PASTEL: Record<string, string> = {
  إدلب: '#e7ecc2', حلب: '#efcfd0', الرقة: '#f4e6b4', 'دير الزور': '#f2ddb2',
  الحسكة: '#e0d0df', حماة: '#cde0c4', حمص: '#ecd2b6', 'ريف دمشق': '#d3e0c2',
  دمشق: '#e7b3ae', درعا: '#f0d9bc', السويداء: '#e9e0b8', القنيطرة: '#e5cfc0',
  اللاذقية: '#e6c7cf', طرطوس: '#ddc2ce', UNDOF: '#e2e0d5',
};

const CELL_COLORS: Record<string, string> = {
  'خلية رشوان': '#9f1239', 'خلية الأحمر': '#b45309', 'خلية عباس': '#1e40af',
  'خلية سلقين': '#5b21b6', 'خلية أبو الملح': '#0f766e', 'خلية علولو': '#334155',
};

const MONTHS_AR = [
  { v: '01', l: 'يناير (1)' }, { v: '02', l: 'فبراير (2)' }, { v: '03', l: 'مارس (3)' },
  { v: '04', l: 'أبريل (4)' }, { v: '05', l: 'مايو (5)' }, { v: '06', l: 'يونيو (6)' },
  { v: '07', l: 'يوليو (7)' }, { v: '08', l: 'أغسطس (8)' }, { v: '09', l: 'سبتمبر (9)' },
  { v: '10', l: 'أكتوبر (10)' }, { v: '11', l: 'نوفمبر (11)' }, { v: '12', l: 'ديسمبر (12)' },
];

type EntityPreset =
  | 'all'
  | 'targets_only'
  | 'events_only'
  | 'receipts_only'
  | 'meetings_only'
  | 'tracks_only'
  | 'targets_and_events';

type SelectedItem =
  | { kind: 'target'; item: TargetRecord }
  | { kind: 'event'; item: EventRecord }
  | { kind: 'track'; item: TrackRecord };

type SearchHit =
  | { kind: 'target'; id: string; title: string; subtitle: string; date?: string | null; item: TargetRecord }
  | { kind: 'event'; id: string; title: string; subtitle: string; date?: string | null; item: EventRecord }
  | { kind: 'track'; id: string; title: string; subtitle: string; date?: string | null; item: TrackRecord };

const BASEMAPS: Array<{ id: BasemapMode; label: string; sub: string; swatch: string }> = [
  { id: 'osm', label: 'الشوارع', sub: 'OpenStreetMap · افتراضية', swatch: 'from-emerald-100 via-sky-100 to-amber-100' },
  { id: 'topo', label: 'ارتفاعات', sub: 'OpenTopoMap', swatch: 'from-emerald-200 via-amber-200 to-stone-300' },
  { id: 'flat', label: 'فاتحة بسيطة', sub: 'بدون ارتفاعات', swatch: 'from-slate-50 via-stone-100 to-sky-50' },
  { id: 'satellite', label: 'قمر صناعي', sub: 'Esri Imagery', swatch: 'from-emerald-900 via-stone-700 to-slate-900' },
  { id: 'hybrid', label: 'هجين', sub: 'قمر + أسماء', swatch: 'from-teal-900 via-slate-700 to-amber-900' },
  { id: 'atlas', label: 'أطلس عربي', sub: 'محافظات سوريا', swatch: 'from-lime-100 via-rose-100 to-amber-100' },
  { id: 'dark', label: 'داكنة', sub: 'Carto Dark', swatch: 'from-slate-800 via-slate-900 to-zinc-950' },
];

function statusColor(status?: string) {
  switch (status) {
    case 'نشط': return '#e11d48';
    case 'خامل': return '#d97706';
    case 'معتقل': return '#1d4ed8';
    case 'متوقف': return '#0f766e';
    default: return '#64748b';
  }
}

function trackColor(km: number) {
  if (km < 5) return '#0891b2';
  if (km < 30) return '#0284c7';
  if (km <= 100) return '#d97706';
  return '#e11d48';
}

function toLatLngLines(geometry: TrackRecord['geometry']): Array<Array<[number, number]>> {
  if (geometry.type === 'LineString') {
    return [geometry.coordinates.map(([lng, lat]) => [lat, lng])];
  }
  return geometry.coordinates.map((line) => line.map(([lng, lat]) => [lat, lng]));
}

function splitParticipants(summary?: string | null): Set<string> {
  if (!summary) return new Set();
  return new Set(
    summary
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

function isSameEvent(a: EventRecord, b: EventRecord): boolean {
  return a.event_id === b.event_id && a.event_date === b.event_date && a.fid === b.fid;
}

function polygonCenter(geom: { type: string; coordinates: unknown }): [number, number] | null {
  try {
    const ring =
      geom.type === 'Polygon'
        ? (geom.coordinates as number[][][])[0]
        : (geom.coordinates as number[][][][])[0][0];
    if (!ring?.length) return null;
    let sLat = 0, sLng = 0;
    for (const [lng, lat] of ring) { sLng += lng; sLat += lat; }
    return [sLat / ring.length, sLng / ring.length];
  } catch { return null; }
}

function ZoomWatcher({ onZoom }: { onZoom: (z: number) => void }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()) });
  useEffect(() => { onZoom(map.getZoom()); }, [map, onZoom]);
  return null;
}

function MapController({ mapRef }: { mapRef: React.MutableRefObject<L.Map | null> }) {
  const map = useMap();
  useEffect(() => { mapRef.current = map; }, [map, mapRef]);
  return null;
}

function HeatmapLayer({ points, gradient }: { points: Array<[number, number, number]>; gradient: Record<number, string> }) {
  const map = useMap();
  useEffect(() => {
    const fn = (L as unknown as { heatLayer?: (p: Array<[number, number, number]>, o: unknown) => L.Layer }).heatLayer;
    if (!fn || points.length === 0) return;
    const layer = fn(points, { radius: 24, blur: 18, maxZoom: 14, gradient });
    layer.addTo(map);
    return () => { map.removeLayer(layer); };
  }, [map, points, gradient]);
  return null;
}

function TrackArrowsLayer({ tracks }: { tracks: TrackRecord[] }) {
  const map = useMap();
  useEffect(() => {
    const decFn = (L as unknown as { polylineDecorator?: (p: L.Polyline, o: unknown) => L.Layer }).polylineDecorator;
    const sym = (L as unknown as { Symbol?: { arrowHead: (o: unknown) => unknown } }).Symbol;
    if (!decFn || !sym) return;
    const grp = L.layerGroup();
    for (const tr of tracks) {
      if (tr.calc_length_km < 5) continue;
      const col = trackColor(tr.calc_length_km);
      for (const line of toLatLngLines(tr.geometry)) {
        if (line.length < 2) continue;
        decFn(L.polyline(line), {
          patterns: [{
            offset: '28%', repeat: '48%',
            symbol: sym.arrowHead({ pixelSize: 8, polygon: true, pathOptions: { stroke: false, fillOpacity: 0.92, color: col } }),
          }],
        }).addTo(grp);
      }
    }
    grp.addTo(map);
    return () => { map.removeLayer(grp); };
  }, [map, tracks]);
  return null;
}

export function InteractiveMapPage() {
  const ui = useUiStore();
  const { user, logout } = useAuth();
  const mapRef = useRef<L.Map | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);

  // Rich Filters
  const [preset, setPreset] = useState<EntityPreset>('all');
  const [filterYear, setFilterYear] = useState('all');
  const [filterMonth, setFilterMonth] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterCell, setFilterCell] = useState('all');
  const [filterNationality, setFilterNationality] = useState('all');
  const [filterDistrict, setFilterDistrict] = useState('all');
  const [filterMode, setFilterMode] = useState('all');
  const [filterLength, setFilterLength] = useState('all');
  const [filterTargetName, setFilterTargetName] = useState('all');

  const [selected, setSelected] = useState<SelectedItem | null>(null);
  const [focusedPerson, setFocusedPerson] = useState<TargetRecord | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [timelineLimit, setTimelineLimit] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);

  const { data, isLoading, error } = useMapGeoJson();

  // Keyboard accessibility: "/" focuses search, Escape closes open overlays
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
        return;
      }
      if (e.key !== 'Escape') return;
      if (searchOpen) setSearchOpen(false);
      else if (menuOpen) setMenuOpen(false);
      else if (filterOpen) setFilterOpen(false);
      else if (layersOpen) setLayersOpen(false);
      else if (selected) setSelected(null);
      else if (timelineOpen) setTimelineOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, menuOpen, filterOpen, layersOpen, selected, timelineOpen]);

  // Close search dropdown when clicking outside the search capsule
  useEffect(() => {
    if (!searchOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [searchOpen]);

  // Dynamic dropdown options extracted from real data
  const options = useMemo(() => {
    const years = new Set(['2025', '2026', '2027']);
    const cells = new Set<string>();
    const nats = new Set<string>();
    const districts = new Set<string>();
    const names: string[] = [];

    for (const t of data?.targets ?? []) {
      if (t.affiliated_cell) cells.add(t.affiliated_cell);
      if (t.nationality) nats.add(t.nationality);
      if (t.district) districts.add(t.district);
      if (t.last_activity_date) years.add(t.last_activity_date.slice(0, 4));
      names.push(t.code);
    }
    for (const e of data?.events ?? []) {
      if (e.event_date) years.add(e.event_date.slice(0, 4));
      if (e.district) districts.add(e.district);
    }
    for (const tr of data?.tracks ?? []) {
      if (tr.track_date) years.add(tr.track_date.slice(0, 4));
    }

    return {
      years: Array.from(years).sort(),
      cells: Array.from(cells).sort((a, b) => a.localeCompare(b, 'ar')),
      nats: Array.from(nats).sort((a, b) => a.localeCompare(b, 'ar')),
      districts: Array.from(districts).sort((a, b) => a.localeCompare(b, 'ar')),
      names: Array.from(new Set(names)).sort((a, b) => a.localeCompare(b, 'ar')),
    };
  }, [data]);

  const sortedDates = useMemo(() => {
    if (!data) return [];
    const s = new Set<string>();
    data.events.forEach((e) => e.event_date && s.add(e.event_date));
    data.tracks.forEach((t) => t.track_date && s.add(t.track_date));
    return Array.from(s).sort();
  }, [data]);

  const activeTimelineLimit = timelineLimit || sortedDates[sortedDates.length - 1] || '';

  useEffect(() => {
    if (!isPlaying || sortedDates.length === 0) return;
    const timer = window.setInterval(() => {
      setTimelineLimit((prev) => {
        const idx = sortedDates.indexOf(prev || sortedDates[0]);
        if (idx >= sortedDates.length - 1) {
          setIsPlaying(false);
          return sortedDates[sortedDates.length - 1];
        }
        return sortedDates[idx + 1];
      });
    }, 620);
    return () => window.clearInterval(timer);
  }, [isPlaying, sortedDates]);

  const matchDate = useCallback(
    (d?: string | null) => {
      if (!d) return filterYear === 'all' && filterMonth === 'all' && !dateFrom && !dateTo;
      if (filterYear !== 'all' && !d.startsWith(`${filterYear}-`)) return false;
      if (filterMonth !== 'all' && d.slice(5, 7) !== filterMonth) return false;
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      if (timelineOpen && activeTimelineLimit && d > activeTimelineLimit) return false;
      return true;
    },
    [filterYear, filterMonth, dateFrom, dateTo, timelineOpen, activeTimelineLimit],
  );

  // Derived visibility from preset + layer switches
  const presetShowsTargets = ['all', 'targets_only', 'targets_and_events'].includes(preset);
  const presetShowsEvents = ['all', 'events_only', 'receipts_only', 'meetings_only', 'targets_and_events'].includes(preset);
  const presetShowsTracks = ['all', 'tracks_only'].includes(preset);

  const visibleTargets = useMemo(() => {
    if (!data || !presetShowsTargets || !ui.showTargets) return [];
    let list = data.targets;
    if (focusedPerson) return [focusedPerson];
    if (filterTargetName !== 'all') list = list.filter((t) => t.code === filterTargetName);
    if (filterStatus !== 'all') list = list.filter((t) => t.target_status === filterStatus);
    if (filterCell !== 'all') list = list.filter((t) => t.affiliated_cell === filterCell);
    if (filterNationality !== 'all') list = list.filter((t) => t.nationality === filterNationality);
    if (filterDistrict !== 'all') list = list.filter((t) => t.district === filterDistrict);
    if (filterYear !== 'all' || filterMonth !== 'all' || dateFrom || dateTo) {
      list = list.filter((t) => matchDate(t.last_activity_date));
    }
    return list;
  }, [data, presetShowsTargets, ui.showTargets, focusedPerson, filterTargetName, filterStatus, filterCell, filterNationality, filterDistrict, filterYear, filterMonth, dateFrom, dateTo, matchDate]);

  // Precompute exact participant tokens per event (avoids substring false matches like "سمر" in "أبو سمر")
  const eventParticipants = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const e of data?.events ?? []) {
      map.set(`${e.event_id}-${e.event_date}-${e.fid ?? ''}`, splitParticipants(e.participants_summary));
    }
    return map;
  }, [data]);

  const eventHasPerson = useCallback(
    (e: EventRecord, code: string) =>
      eventParticipants.get(`${e.event_id}-${e.event_date}-${e.fid ?? ''}`)?.has(code.trim()) ?? false,
    [eventParticipants],
  );

  const visibleEvents = useMemo(() => {
    if (!data || !presetShowsEvents || !ui.showEvents) return [];
    let list = data.events;
    if (preset === 'receipts_only') list = list.filter((e) => e.event_type === 'استلام');
    if (preset === 'meetings_only') list = list.filter((e) => e.event_type === 'لقاء');
    if (focusedPerson) list = list.filter((e) => eventHasPerson(e, focusedPerson.code));
    if (filterTargetName !== 'all') list = list.filter((e) => eventHasPerson(e, filterTargetName));
    if (filterDistrict !== 'all') list = list.filter((e) => e.district === filterDistrict);
    list = list.filter((e) => matchDate(e.event_date));
    return list;
  }, [data, presetShowsEvents, ui.showEvents, preset, focusedPerson, filterTargetName, filterDistrict, matchDate, eventHasPerson]);

  const visibleTracks = useMemo(() => {
    if (!data || !presetShowsTracks || !ui.showTracks) return [];
    let list = data.tracks;
    if (focusedPerson) list = list.filter((tr) => tr.driver_person_id === focusedPerson.person_id);
    if (filterTargetName !== 'all') list = list.filter((tr) => tr.driver_name === filterTargetName);
    if (filterMode !== 'all') list = list.filter((tr) => tr.mode_transport === filterMode);
    if (filterLength === 'lt5') list = list.filter((tr) => tr.calc_length_km < 5);
    if (filterLength === '5to30') list = list.filter((tr) => tr.calc_length_km >= 5 && tr.calc_length_km < 30);
    if (filterLength === '30to100') list = list.filter((tr) => tr.calc_length_km >= 30 && tr.calc_length_km <= 100);
    if (filterLength === 'gt100') list = list.filter((tr) => tr.calc_length_km > 100);
    list = list.filter((tr) => matchDate(tr.track_date));
    return list;
  }, [data, presetShowsTracks, ui.showTracks, focusedPerson, filterTargetName, filterMode, filterLength, matchDate]);

  const activeFiltersCount = [
    preset !== 'all', filterYear !== 'all', filterMonth !== 'all',
    Boolean(dateFrom), Boolean(dateTo), filterStatus !== 'all',
    filterCell !== 'all', filterNationality !== 'all', filterDistrict !== 'all',
    filterMode !== 'all', filterLength !== 'all', filterTargetName !== 'all',
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setPreset('all');
    setFilterYear('all');
    setFilterMonth('all');
    setDateFrom('');
    setDateTo('');
    setFilterStatus('all');
    setFilterCell('all');
    setFilterNationality('all');
    setFilterDistrict('all');
    setFilterMode('all');
    setFilterLength('all');
    setFilterTargetName('all');
    setFocusedPerson(null);
    setTimelineLimit('');
    toast.success('تم مسح جميع الفلاتر');
  };

  // Sequential basemap switcher with toast feedback!
  const cycleBasemap = (dir: 1 | -1) => {
    const idx = BASEMAPS.findIndex((b) => b.id === ui.basemap);
    const next = BASEMAPS[(idx + dir + BASEMAPS.length) % BASEMAPS.length];
    ui.setBasemap(next.id);
    toast.info(`نوع الخريطة: ${next.label} (${next.sub})`, { duration: 1500 });
  };

  const targetByCode = useMemo(() => {
    const m = new Map<string, TargetRecord>();
    for (const t of data?.targets ?? []) m.set(t.code.trim(), t);
    return m;
  }, [data]);

  const targetById = useMemo(() => {
    const m = new Map<number, TargetRecord>();
    for (const t of data?.targets ?? []) m.set(t.person_id, t);
    return m;
  }, [data]);

  const flyToPoint = useCallback((lat: number, lng: number, targetZoom = 13) => {
    mapRef.current?.flyTo([lat, lng], Math.max(mapRef.current.getZoom(), targetZoom), { duration: 0.75 });
  }, []);

  const flyToTrack = useCallback((tr: TrackRecord) => {
    const pts = toLatLngLines(tr.geometry).flat();
    if (pts.length >= 2) {
      mapRef.current?.fitBounds(L.latLngBounds(pts), { padding: [90, 90], maxZoom: 13 });
    }
  }, []);

  // Build collision-free prioritized label items!
  const declutterItems = useMemo<DeclutterLabelItem[]>(() => {
    const items: DeclutterLabelItem[] = [];

    if (ui.showEventLabels) {
      for (const e of visibleEvents) {
        const isReceipt = e.event_type === 'استلام';
        const isSel = selected?.kind === 'event' && isSameEvent(selected.item, e);
        items.push({
          id: `ev-${e.event_id}-${e.fid ?? ''}`,
          lat: e.geom_lat,
          lng: e.geom_lng,
          text: e.event_label,
          date: e.event_date,
          variant: isReceipt ? 'receipt' : 'event',
          priority: isSel ? 100 : isReceipt ? 92 : 60 + Math.min(20, e.linked_persons_count * 4),
          onClick: () => {
            setSelected({ kind: 'event', item: e });
            flyToPoint(e.geom_lat, e.geom_lng, 12);
          },
        });
      }
    }

    if (ui.showTargetLabels) {
      for (const t of visibleTargets) {
        const isSel = selected?.kind === 'target' && selected.item.person_id === t.person_id;
        const isFoc = focusedPerson?.person_id === t.person_id;
        items.push({
          id: `tg-${t.person_id}`,
          lat: t.geom_lat,
          lng: t.geom_lng,
          text: t.code,
          date: t.last_activity_date,
          variant: 'target',
          priority: isSel || isFoc ? 100 : 40 + Math.min(35, t.actual_total_links * 2),
          onClick: () => {
            setSelected({ kind: 'target', item: t });
            flyToPoint(t.geom_lat, t.geom_lng, 12);
          },
        });
      }
    }

    if (ui.showTrackLabels && zoom >= 9) {
      for (const tr of visibleTracks) {
        if (tr.calc_length_km < (zoom >= 12 ? 4 : 25) && focusedPerson === null) continue;
        const lines = toLatLngLines(tr.geometry);
        const midLine = lines[0];
        if (!midLine?.length) continue;
        const midPt = midLine[Math.floor(midLine.length / 2)];
        const isSel = selected?.kind === 'track' && selected.item.track_id === tr.track_id;
        items.push({
          id: `tr-${tr.track_id}`,
          lat: midPt[0],
          lng: midPt[1],
          text: `م#${tr.track_id} ${tr.driver_name || ''} (${Math.round(tr.calc_length_km)}كم)`,
          date: tr.track_date,
          variant: 'track',
          priority: isSel ? 100 : 35 + Math.min(20, Math.round(tr.calc_length_km / 20)),
          onClick: () => {
            setSelected({ kind: 'track', item: tr });
            flyToTrack(tr);
          },
        });
      }
    }

    return items;
  }, [visibleEvents, visibleTargets, visibleTracks, ui.showEventLabels, ui.showTargetLabels, ui.showTrackLabels, selected, focusedPerson, zoom, flyToPoint, flyToTrack]);

  // Search autocomplete
  const searchResults = useMemo<SearchHit[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !data) return [];
    const hits: SearchHit[] = [];
    for (const t of data.targets) {
      if (t.code.toLowerCase().includes(q) || (t.full_name || '').toLowerCase().includes(q) || (t.affiliated_cell || '').toLowerCase().includes(q) || String(t.person_id) === q) {
        hits.push({ kind: 'target', id: `t-${t.person_id}`, title: t.full_name || t.code, subtitle: `موقع · ${t.target_status}`, date: t.last_activity_date, item: t });
      }
      if (hits.length >= 6) break;
    }
    for (const e of data.events) {
      if (e.event_title.toLowerCase().includes(q) || e.event_date.includes(q) || (e.district || '').toLowerCase().includes(q) || String(e.event_id) === q) {
        hits.push({ kind: 'event', id: `e-${e.event_id}-${e.fid ?? ''}`, title: e.event_title, subtitle: `حدث #${e.event_id} · ${e.event_type}`, date: e.event_date, item: e });
      }
      if (hits.length >= 11) break;
    }
    for (const tr of data.tracks) {
      if ((tr.driver_name || '').toLowerCase().includes(q) || (tr.starting_point || '').toLowerCase().includes(q) || tr.track_date.includes(q) || String(tr.track_id) === q) {
        hits.push({ kind: 'track', id: `tr-${tr.track_id}`, title: `مسار #${tr.track_id}: ${tr.driver_name || ''} (${Math.round(tr.calc_length_km)} كم)`, subtitle: `${tr.starting_point || '—'} ← ${tr.arrival_point || '—'}`, date: tr.track_date, item: tr });
      }
      if (hits.length >= 15) break;
    }
    return hits.slice(0, 12);
  }, [searchQuery, data]);

  const selectedPersonEvents = useMemo(() => {
    if (!selected || selected.kind !== 'target' || !data) return [];
    return data.events
      .filter((e) => eventHasPerson(e, selected.item.code))
      .sort((a, b) => (b.event_date || '').localeCompare(a.event_date || ''));
  }, [selected, data, eventHasPerson]);

  const selectedPersonTracks = useMemo(() => {
    if (!selected || selected.kind !== 'target' || !data) return [];
    return data.tracks.filter((tr) => tr.driver_person_id === selected.item.person_id).sort((a, b) => (b.track_date || '').localeCompare(a.track_date || ''));
  }, [selected, data]);

  const targetHeatPts = useMemo<Array<[number, number, number]>>(
    () => visibleTargets.map((t) => [t.geom_lat, t.geom_lng, Math.min(1, 0.35 + (t.actual_total_links || 0) * 0.05)]),
    [visibleTargets],
  );
  const eventHeatPts = useMemo<Array<[number, number, number]>>(
    () => visibleEvents.map((e) => [e.geom_lat, e.geom_lng, e.event_type === 'استلام' ? 1 : 0.6]),
    [visibleEvents],
  );

  const handleCopyCoords = (lat: number, lng: number) => {
    const text = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    if (!navigator.clipboard?.writeText) {
      toast.error('تعذر النسخ التلقائي من هذا المتصفح');
      return;
    }
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedCoords(true);
        toast.success('تم نسخ الإحداثيات');
        setTimeout(() => setCopiedCoords(false), 1800);
      })
      .catch(() => {
        toast.error('تعذر النسخ إلى الحافظة');
      });
  };

  if (isLoading) {
    return (
      <div className="flex h-dvh w-full items-center justify-center bg-slate-100 p-4 dark:bg-slate-950">
        <div className="w-full max-w-72 space-y-3 text-center">
          <Skeleton className="mx-auto h-12 w-12 rounded-full" />
          <Skeleton className="mx-auto h-5 w-48 max-w-full" />
          <p className="text-xs text-slate-500">جاري تجهيز الخرائط التفاعلية...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex h-dvh w-full items-center justify-center bg-slate-50 p-4 sm:p-6 dark:bg-slate-950">
        <div className="w-full max-w-sm rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-xl dark:border-rose-900 dark:bg-slate-900">
          <p className="font-bold text-rose-600">تعذر تحميل بيانات الخريطة</p>
          <p className="mt-1 text-xs text-slate-500">تأكد من تشغيل الخادم الخلفي.</p>
          <Button className="mt-4" onClick={() => window.location.reload()}>إعادة المحاولة</Button>
        </div>
      </div>
    );
  }

  const currentBmIndex = Math.max(0, BASEMAPS.findIndex((b) => b.id === ui.basemap));
  const currentBm = BASEMAPS[currentBmIndex] ?? BASEMAPS[0];
  const anyLabelsOn = ui.showTargetLabels || ui.showEventLabels || ui.showTrackLabels;
  const toggleAllLabels = () => {
    const next = !anyLabelsOn;
    if (ui.showTargetLabels !== next) ui.toggleLayer('showTargetLabels');
    if (ui.showEventLabels !== next) ui.toggleLayer('showEventLabels');
    if (ui.showTrackLabels !== next) ui.toggleLayer('showTrackLabels');
    toast.info(next ? 'تم إظهار التسميات' : 'تم إخفاء التسميات لعرض أنقى', { duration: 1300 });
  };
  const dateIndex = Math.max(0, sortedDates.indexOf(activeTimelineLimit));

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-slate-200 dark:bg-slate-950">
      {/* FULL-SCREEN MAP */}
      <MapContainer
        center={[36.02, 36.75]}
        zoom={10}
        zoomControl={false}
        className="z-0 h-full w-full"
        style={{ background: ui.basemap === 'atlas' ? '#cce0ee' : undefined }}
      >
        <MapController mapRef={mapRef} />
        <ZoomWatcher onZoom={setZoom} />

        {/* 7 Basemaps! */}
        {ui.basemap === 'flat' ? (
          <TileLayer key="bm-flat" attribution="&copy; CARTO" url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png" />
        ) : null}
        {ui.basemap === 'osm' ? (
          <TileLayer key="bm-osm" attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        ) : null}
        {ui.basemap === 'topo' ? (
          <TileLayer key="bm-topo" attribution="&copy; OpenTopoMap" url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png" maxZoom={17} />
        ) : null}
        {ui.basemap === 'satellite' ? (
          <TileLayer key="bm-sat" attribution="&copy; Esri" url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" />
        ) : null}
        {ui.basemap === 'hybrid' ? (
          <LayerGroup key="bm-hybrid">
            <TileLayer attribution="&copy; Esri" url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" />
            <TileLayer url="https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}" />
          </LayerGroup>
        ) : null}
        {ui.basemap === 'dark' ? (
          <TileLayer key="bm-dark" attribution="&copy; CARTO" url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
        ) : null}

        {ui.basemap === 'atlas' ? (
          <LayerGroup key="bm-atlas">
            <GeoJSON
              data={{ type: 'FeatureCollection', features: data.countries.map((c) => ({ type: 'Feature', properties: c, geometry: c.geometry })) } as unknown as GeoJSON.GeoJsonObject}
              style={(f) => ({
                fillColor: f?.properties?.is_syria === 1 ? '#fcfaf2' : '#f4f1e8',
                fillOpacity: 1,
                color: f?.properties?.is_syria === 1 ? '#1e293b' : '#475569',
                weight: f?.properties?.is_syria === 1 ? 2 : 1,
              })}
            />
            <GeoJSON
              data={{ type: 'FeatureCollection', features: data.governorates.map((g) => ({ type: 'Feature', properties: g, geometry: g.geometry })) } as unknown as GeoJSON.GeoJsonObject}
              style={(f) => ({
                fillColor: GOV_PASTEL[f?.properties?.name_ar] || '#e5e7eb',
                fillOpacity: 0.92,
                color: '#64748b',
                weight: 1,
              })}
            />
            {data.governorates.filter((g) => g.name_ar !== 'UNDOF').map((g) => {
              const p = polygonCenter(g.geometry);
              return p ? <Marker key={`gl-${g.name_en}`} position={p} interactive={false} icon={L.divIcon({ className: 'gis-gov-label', html: g.name_ar, iconSize: [0, 0] })} /> : null;
            })}
            {data.countries.filter((c) => !c.is_syria && ['TUR', 'IRQ', 'JOR', 'LBN', 'PSE', 'CYP'].includes(c.iso_a3)).map((c) => {
              const p = polygonCenter(c.geometry);
              return p ? <Marker key={`cl-${c.iso_a3}`} position={p} interactive={false} icon={L.divIcon({ className: 'gis-country-label', html: c.name_ar, iconSize: [0, 0] })} /> : null;
            })}
          </LayerGroup>
        ) : null}

        {/* Cell Zones */}
        {ui.showCellZones ? (
          <LayerGroup>
            <GeoJSON
              key="cell-zones"
              data={{ type: 'FeatureCollection', features: data.cellZones.map((z) => ({ type: 'Feature', properties: z, geometry: z.geometry })) } as unknown as GeoJSON.GeoJsonObject}
              style={(f) => {
                const col = CELL_COLORS[f?.properties?.cell_name] || '#475569';
                return { fillColor: col, fillOpacity: 0.16, color: col, weight: 2, dashArray: '6 5' };
              }}
            />
            {data.cellZones.map((z) => {
              const p = polygonCenter(z.geometry);
              return p ? <Marker key={`cz-${z.cell_name}`} position={p} interactive={false} icon={L.divIcon({ className: 'gis-pill-icon', html: `<div class="gis-cell-label">${z.zone_label}</div>`, iconSize: [0, 0] })} /> : null;
            })}
          </LayerGroup>
        ) : null}

        {/* Heatmaps */}
        {ui.showTargetHeat ? <HeatmapLayer points={targetHeatPts} gradient={{ 0.2: '#453b52', 0.5: '#dc2626', 0.8: '#f59e0b', 1: '#fef08a' }} /> : null}
        {ui.showEventHeat ? <HeatmapLayer points={eventHeatPts} gradient={{ 0.25: '#06b6d4', 0.55: '#6366f1', 0.8: '#c026d3', 1: '#fde047' }} /> : null}

        {/* Tracks */}
        {visibleTracks.map((tr) => {
          const isSel = selected?.kind === 'track' && selected.item.track_id === tr.track_id;
          return (
            <Polyline
              key={`tr-${tr.track_id}`}
              positions={toLatLngLines(tr.geometry)}
              pathOptions={{
                color: isSel ? '#2563eb' : trackColor(tr.calc_length_km),
                weight: isSel ? 6 : tr.calc_length_km > 100 ? 3.5 : 2.5,
                opacity: isSel ? 1 : 0.86,
                className: isSel ? 'gis-track-selected' : undefined,
              }}
              eventHandlers={{ click: () => setSelected({ kind: 'track', item: tr }) }}
            >
              <Tooltip sticky direction="top" className="gis-hover-tooltip">
                مسار #{tr.track_id}: {tr.driver_name || 'غير محدد'} ({tr.calc_length_km} كم) · {tr.track_date}
              </Tooltip>
            </Polyline>
          );
        })}
        {ui.showTrackArrows ? <TrackArrowsLayer tracks={visibleTracks} /> : null}

        {/* Targets */}
        {visibleTargets.map((t) => {
          const isSel = selected?.kind === 'target' && selected.item.person_id === t.person_id;
          const isFoc = focusedPerson?.person_id === t.person_id;
          const r = isSel || isFoc ? 10 : Math.min(9.5, 4.8 + Math.sqrt(t.actual_total_links || 0) * 1.0);
          return (
            <LayerGroup key={`tg-${t.person_id}`}>
              {isSel || isFoc ? (
                <CircleMarker center={[t.geom_lat, t.geom_lng]} radius={17} pathOptions={{ fillColor: '#f59e0b', fillOpacity: 0.3, color: '#b45309', weight: 2.5, className: 'gis-marker-pulse' }} />
              ) : null}
              <CircleMarker
                center={[t.geom_lat, t.geom_lng]}
                radius={r}
                pathOptions={{ fillColor: statusColor(t.target_status), fillOpacity: 0.95, color: '#ffffff', weight: isSel ? 3 : 1.6 }}
                eventHandlers={{ click: () => { setSelected({ kind: 'target', item: t }); flyToPoint(t.geom_lat, t.geom_lng, 12); } }}
              >
                <Tooltip direction="top" className="gis-hover-tooltip">
                  ● {t.code} ({t.target_status}) {t.last_activity_date ? `· ${t.last_activity_date}` : ''}
                </Tooltip>
              </CircleMarker>
            </LayerGroup>
          );
        })}

        {/* Events */}
        {visibleEvents.map((e, idx) => {
          const isRec = e.event_type === 'استلام';
          const isSel = selected?.kind === 'event' && isSameEvent(selected.item, e);
          return (
            <CircleMarker
              key={`ev-${e.event_id}-${idx}`}
              center={[e.geom_lat, e.geom_lng]}
              radius={isSel ? 11 : isRec ? 9 : 6}
              pathOptions={{
                fillColor: isRec ? '#eab308' : '#7c3aed',
                fillOpacity: 0.96,
                color: isRec ? '#78350f' : '#ffffff',
                weight: isSel ? 3 : 1.8,
              }}
              eventHandlers={{ click: () => { setSelected({ kind: 'event', item: e }); flyToPoint(e.geom_lat, e.geom_lng, 12); } }}
            >
              <Tooltip direction="top" className="gis-hover-tooltip">
                {isRec ? '★' : '◆'} {e.event_title} · {e.event_date}
              </Tooltip>
            </CircleMarker>
          );
        })}

        {/* COLLISION-FREE PRIORITY LABEL ENGINE */}
        <LabelDeclutterLayer
          items={declutterItems}
          showDates={ui.showDatesInLabels}
          maxLabels={zoom >= 13 ? 65 : zoom >= 11 ? 38 : 20}
        />
      </MapContainer>

      {/* FLOATING TOP COMMAND BAR: Search + Unified Segmented Filters + Brand Badge */}
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none fixed inset-x-2.5 top-[max(0.625rem,env(safe-area-inset-top))] z-[500] flex flex-col gap-2 sm:inset-x-3 sm:top-[max(0.75rem,env(safe-area-inset-top))]"
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Search Input Capsule */}
            <div ref={searchBoxRef} className="relative w-full min-w-0 sm:w-[310px] md:w-[335px]">
              <div className="flex h-11 items-center gap-1.5 rounded-2xl border border-white/80 bg-white/92 px-1.5 shadow-[0_8px_30px_rgba(15,23,42,0.12)] backdrop-blur-xl transition-all focus-within:border-amber-400/80 focus-within:ring-2 focus-within:ring-amber-400/20 sm:px-2 dark:border-slate-700/80 dark:bg-slate-900/92">
                <button
                  type="button"
                  onClick={() => setMenuOpen(true)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-700 transition-colors hover:bg-slate-100 sm:h-8 sm:w-8 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="القائمة الرئيسية"
                >
                  <Menu className="h-4.5 w-4.5" />
                </button>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
                  placeholder="ابحث عن موقع، لقاء، مسار، أو تاريخ..."
                  className="min-w-0 flex-1 bg-transparent text-base font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none sm:text-xs dark:text-slate-100"
                />
                {searchQuery ? (
                  <button type="button" onClick={() => { setSearchQuery(''); setSearchOpen(false); }} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer" aria-label="مسح البحث">
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <div className="flex items-center gap-1 pe-1">
                    <kbd className="hidden rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-400 sm:inline-block dark:border-slate-700 dark:bg-slate-800">/</kbd>
                    <Search className="h-4 w-4 text-slate-400" />
                  </div>
                )}
              </div>

              <AnimatePresence>
                {searchOpen && searchQuery.trim().length > 0 ? (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    className="gis-scroll absolute inset-x-0 top-13 max-h-80 overflow-y-auto rounded-2xl border border-slate-200/90 bg-white/98 p-1.5 shadow-2xl backdrop-blur-xl dark:border-slate-700 dark:bg-slate-900/98"
                  >
                    {searchResults.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">لا توجد نتائج مطابقة</div>
                    ) : (
                      searchResults.map((hit) => (
                        <button
                          key={hit.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery(hit.title);
                            if (hit.kind === 'track') {
                              setSelected({ kind: 'track', item: hit.item });
                              flyToTrack(hit.item);
                            } else {
                              setSelected(hit.kind === 'target' ? { kind: 'target', item: hit.item } : { kind: 'event', item: hit.item });
                              flyToPoint(hit.item.geom_lat, hit.item.geom_lng, 13);
                            }
                          }}
                          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-start transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <div className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
                            hit.kind === 'target' ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300' : hit.kind === 'event' ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300' : 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
                          )}>
                            {hit.kind === 'target' ? <MapPin className="h-4 w-4" /> : hit.kind === 'event' ? <Calendar className="h-4 w-4" /> : <RouteIcon className="h-4 w-4" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold">{hit.title}</div>
                            <div className="truncate text-[11px] text-slate-500">{hit.subtitle}</div>
                          </div>
                          {hit.date ? <span className="font-mono text-[10px] text-slate-400" dir="ltr">{hit.date}</span> : null}
                        </button>
                      ))
                    )}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            {/* Unified Segmented Entity Switcher + Advanced Filter Trigger */}
            <div className="gis-scroll flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
              <div className="inline-flex h-11 shrink-0 items-center gap-0.5 rounded-2xl border border-white/80 bg-white/90 p-1 shadow-[0_8px_30px_rgba(15,23,42,0.1)] backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/90">
                {(
                  [
                    { id: 'all', label: 'الكل', dot: 'bg-amber-400' },
                    { id: 'targets_only', label: 'مواقع', count: visibleTargets.length, dot: 'bg-rose-500' },
                    { id: 'events_only', label: 'أحداث', count: visibleEvents.length, dot: 'bg-violet-500' },
                    { id: 'receipts_only', label: 'استلام', icon: '★', dot: 'bg-amber-500' },
                    { id: 'tracks_only', label: 'مسارات', count: visibleTracks.length, dot: 'bg-sky-500' },
                  ] as Array<{ id: EntityPreset; label: string; count?: number; icon?: string; dot: string }>
                ).map((chip) => {
                  const active = preset === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setPreset(chip.id)}
                      className={cn(
                        'relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[11.5px] font-bold transition-colors cursor-pointer',
                        active
                          ? 'text-amber-300 dark:text-slate-950'
                          : 'text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white',
                      )}
                    >
                      {active ? (
                        <motion.span
                          layoutId="active-preset-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-xl bg-slate-900 shadow-sm dark:bg-amber-400"
                        />
                      ) : null}
                      <span className={cn('relative z-10 h-2 w-2 rounded-full', active ? 'bg-amber-400 dark:bg-slate-950' : chip.dot)} />
                      <span className="relative z-10">{chip.label}{chip.icon ? ` ${chip.icon}` : ''}</span>
                      {typeof chip.count === 'number' ? (
                        <span className={cn(
                          'relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums leading-none',
                          active ? 'bg-white/15 text-white dark:bg-slate-950/15 dark:text-slate-950' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                        )}>
                          {chip.count}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setFilterOpen((o) => !o)}
                className={cn(
                  'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border px-3.5 text-xs font-bold shadow-[0_8px_30px_rgba(15,23,42,0.1)] backdrop-blur-xl transition-all cursor-pointer',
                  filterOpen || activeFiltersCount > 0
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                    : 'border-white/80 bg-white/92 text-slate-800 hover:bg-white dark:border-slate-700/80 dark:bg-slate-900/92 dark:text-slate-100',
                )}
              >
                <Filter className="h-3.5 w-3.5" />
                <span>فلاتر</span>
                {activeFiltersCount > 0 ? (
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-slate-950 dark:bg-slate-950 dark:text-amber-300">
                    {activeFiltersCount}
                  </span>
                ) : null}
              </button>

              {activeFiltersCount > 0 ? (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex h-11 shrink-0 items-center gap-1 rounded-2xl border border-rose-200 bg-rose-50/95 px-3 text-xs font-bold text-rose-700 shadow-lg backdrop-blur-xl transition-colors hover:bg-rose-100 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" /> مسح
                </button>
              ) : null}
            </div>
          </div>

          {/* Right Brand Emblem + Quick Theme & Dashboard */}
          <div className="hidden h-11 shrink-0 items-center gap-1.5 rounded-2xl border border-white/80 bg-slate-900/92 px-2.5 text-white shadow-[0_8px_30px_rgba(15,23,42,0.2)] backdrop-blur-xl xl:flex">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 shadow-sm">
              <Compass className="h-4 w-4" />
            </div>
            <div className="pe-1 text-start leading-tight">
              <div className="text-[11px] font-extrabold tracking-tight text-white">خالد نظم المعلومات الجغرافية</div>
              <div className="text-[9.5px] font-bold text-amber-400" dir="ltr">(GIS) Interactive Atlas</div>
            </div>
            <div className="h-5 w-px bg-white/15" />
            <Link
              to="/dashboard"
              className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              title="لوحة الإحصاءات"
              aria-label="لوحة الإحصاءات"
            >
              <LayoutDashboard className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={ui.toggleTheme}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-white/10 hover:text-amber-300 cursor-pointer"
              title={ui.theme === 'light' ? 'الوضع الداكن' : 'الوضع الفاتح'}
              aria-label="تبديل المظهر"
            >
              {ui.theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* SLIM ANIMATED ADVANCED FILTER PANEL */}
        <AnimatePresence>
          {filterOpen ? (
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="gis-scroll pointer-events-auto max-h-[calc(100dvh-8.25rem)] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white/97 p-3.5 shadow-2xl backdrop-blur-xl sm:p-4 dark:border-slate-700 dark:bg-slate-900/97"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 text-xs font-extrabold sm:text-sm">
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
                  <span className="break-words">تصفية ذكية حسب السنة، الشهر، نوع النشاط، واسم الهدف</span>
                </div>
                <button type="button" onClick={() => setFilterOpen(false)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-slate-100 sm:h-8 sm:w-8 dark:hover:bg-slate-800 cursor-pointer" aria-label="إغلاق لوحة الفلاتر">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">عرض الكيانات</label>
                  <Select className="w-full" value={preset} onChange={(e) => setPreset(e.target.value as EntityPreset)}>
                    <option value="all">الكل (مواقع + أحداث + مسارات)</option>
                    <option value="targets_and_events">مواقع وأحداث الأهداف فقط</option>
                    <option value="targets_only">مواقع الأهداف فقط</option>
                    <option value="events_only">الأحداث فقط (لقاء + استلام)</option>
                    <option value="meetings_only">أحداث اللقاء فقط</option>
                    <option value="receipts_only">أحداث الاستلام فقط ★</option>
                    <option value="tracks_only">المسارات فقط</option>
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">السنة</label>
                  <Select className="w-full" value={filterYear} onChange={(e) => setFilterYear(e.target.value)}>
                    <option value="all">كل السنوات</option>
                    {options.years.map((y) => <option key={y} value={y}>{y}</option>)}
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">الشهر</label>
                  <Select className="w-full" value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)}>
                    <option value="all">كل الشهور</option>
                    {MONTHS_AR.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">اسم الهدف / الكنية</label>
                  <Select className="w-full" value={filterTargetName} onChange={(e) => setFilterTargetName(e.target.value)}>
                    <option value="all">كل الأهداف</option>
                    {options.names.map((n) => <option key={n} value={n}>{n}</option>)}
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">من تاريخ</label>
                  <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">إلى تاريخ</label>
                  <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">حالة الهدف</label>
                  <Select className="w-full" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                    <option value="all">الكل</option>
                    <option value="نشط">نشط</option>
                    <option value="خامل">خامل</option>
                    <option value="مفقود">مفقود</option>
                    <option value="معتقل">معتقل</option>
                    <option value="متوقف">متوقف</option>
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">الخلية</label>
                  <Select className="w-full" value={filterCell} onChange={(e) => setFilterCell(e.target.value)}>
                    <option value="all">كل الخلايا</option>
                    {options.cells.map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">المنطقة</label>
                  <Select className="w-full" value={filterDistrict} onChange={(e) => setFilterDistrict(e.target.value)}>
                    <option value="all">كل المناطق</option>
                    {options.districts.map((d) => <option key={d} value={d}>{d}</option>)}
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">الجنسية</label>
                  <Select className="w-full" value={filterNationality} onChange={(e) => setFilterNationality(e.target.value)}>
                    <option value="all">كل الجنسيات</option>
                    {options.nats.map((n) => <option key={n} value={n}>{n}</option>)}
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">وسيلة النقل</label>
                  <Select className="w-full" value={filterMode} onChange={(e) => setFilterMode(e.target.value)}>
                    <option value="all">الكل</option>
                    <option value="سيارة">سيارة</option>
                    <option value="دراجة نارية">دراجة نارية</option>
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">طول المسار</label>
                  <Select className="w-full" value={filterLength} onChange={(e) => setFilterLength(e.target.value)}>
                    <option value="all">كل الأطوال</option>
                    <option value="lt5">قصير جداً (أقل من 5 كم)</option>
                    <option value="5to30">قصير (5 – 30 كم)</option>
                    <option value="30to100">متوسط (30 – 100 كم)</option>
                    <option value="gt100">بعيد المدى (+100 كم)</option>
                  </Select>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs dark:border-slate-700">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="red">{visibleTargets.length} موقع</Badge>
                  <Badge tone="purple">{visibleEvents.length} حدث</Badge>
                  <Badge tone="blue">{visibleTracks.length} مسار</Badge>
                </div>
                <Button size="sm" variant="outline" onClick={clearAllFilters}>
                  <RotateCcw className="h-3.5 w-3.5" /> إعادة الضبط
                </Button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.div>

      {/* FLOATING DETAILS PANEL: Bottom Sheet on mobile, Side Drawer on tablet/desktop */}
      <AnimatePresence>
        {selected ? (
          <motion.aside
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className="fixed inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-[510] flex max-h-[62dvh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/98 shadow-2xl backdrop-blur-xl md:inset-x-auto md:bottom-4 md:start-3 md:top-[76px] md:max-h-none md:w-[360px] dark:border-slate-700 dark:bg-slate-900/98"
          >
            <div className={cn(
              'flex items-start justify-between gap-2 p-4 text-white',
              selected.kind === 'target' ? 'bg-gradient-to-l from-rose-700 to-slate-900'
                : selected.kind === 'event' ? selected.item.event_type === 'استلام' ? 'bg-gradient-to-l from-amber-600 to-slate-900' : 'bg-gradient-to-l from-violet-700 to-slate-900'
                  : 'bg-gradient-to-l from-sky-700 to-slate-900',
            )}>
              <div className="min-w-0">
                <div className="text-[11px] text-white/80">
                  {selected.kind === 'target' ? `موقع / هدف #${selected.item.person_id}`
                    : selected.kind === 'event' ? `حدث #${selected.item.event_id} · ${selected.item.event_type}`
                      : `مسار #${selected.item.track_id} · ${selected.item.calc_length_km} كم`}
                </div>
                <h2 className="mt-0.5 text-base font-extrabold leading-snug">
                  {selected.kind === 'target' ? selected.item.full_name || selected.item.code
                    : selected.kind === 'event' ? selected.item.event_title
                      : selected.item.driver_name || 'غير محدد'}
                </h2>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="rounded-full bg-white/15 p-1.5 hover:bg-white/25 cursor-pointer" aria-label="إغلاق بطاقة التفاصيل">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="gis-scroll flex-1 space-y-3 overflow-y-auto p-4 text-xs">
              {selected.kind === 'target' ? (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    <StatusBadge status={selected.item.target_status} />
                    <Badge tone="amber">{selected.item.actual_total_links} رابط</Badge>
                    <Badge tone="purple">{selected.item.actual_event_links} حدث</Badge>
                    <Badge tone="blue">{selected.item.actual_track_links} مسار</Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <div><span className="text-slate-500">الدور:</span> <strong>{selected.item.role}</strong></div>
                    <div><span className="text-slate-500">الجنسية:</span> <strong>{selected.item.nationality || '—'}</strong></div>
                    <div><span className="text-slate-500">الخلية:</span> <strong>{selected.item.affiliated_cell || 'بدون'}</strong></div>
                    <div><span className="text-slate-500">آخر نشاط:</span> <strong dir="ltr">{selected.item.last_activity_date || '—'}</strong></div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" className="flex-1" onClick={() => { setFocusedPerson(selected.item); flyToPoint(selected.item.geom_lat, selected.item.geom_lng, 11); toast.success(`تم التركيز على شبكة: ${selected.item.code}`); }}>
                      <Crosshair className="h-3.5 w-3.5" /> اعرض شبكته فقط
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleCopyCoords(selected.item.geom_lat, selected.item.geom_lng)}>
                      {copiedCoords ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    </Button>
                    <a href={`https://www.google.com/maps?q=${selected.item.geom_lat},${selected.item.geom_lng}`} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="outline"><ExternalLink className="h-3.5 w-3.5" /></Button>
                    </a>
                  </div>
                  <div>
                    <h3 className="mb-1.5 font-bold text-violet-700 dark:text-violet-400">الأحداث المرتبطة ({selectedPersonEvents.length})</h3>
                    <div className="space-y-1.5">
                      {selectedPersonEvents.map((ev, i) => (
                        <button key={`${ev.event_id}-${i}`} type="button" onClick={() => { setSelected({ kind: 'event', item: ev }); flyToPoint(ev.geom_lat, ev.geom_lng, 13); }} className="w-full rounded-lg border border-violet-100 bg-violet-50/70 p-2 text-start hover:bg-violet-100 dark:border-violet-900/40 dark:bg-violet-500/10 cursor-pointer">
                          <div className="font-bold">{ev.event_title}</div>
                          <div className="text-[11px] text-slate-500"><span dir="ltr">{ev.event_date}</span> · {ev.district || 'إدلب'}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h3 className="mb-1.5 font-bold text-sky-700 dark:text-sky-400">المسارات المرتبطة ({selectedPersonTracks.length})</h3>
                    <div className="space-y-1.5">
                      {selectedPersonTracks.map((tr) => (
                        <button key={tr.track_id} type="button" onClick={() => { setSelected({ kind: 'track', item: tr }); flyToTrack(tr); }} className="w-full rounded-lg border border-sky-100 bg-sky-50/70 p-2 text-start hover:bg-sky-100 dark:border-sky-900/40 dark:bg-sky-500/10 cursor-pointer">
                          <div className="flex justify-between font-bold"><span>مسار #{tr.track_id} ({tr.calc_length_km} كم)</span><span dir="ltr" className="text-[10px] text-slate-500">{tr.track_date}</span></div>
                          <div className="text-[11px] text-slate-500">{tr.starting_point || '—'} ← {tr.arrival_point || '—'}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}

              {selected.kind === 'event' ? (
                <>
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <div><span className="text-slate-500">التاريخ:</span> <strong dir="ltr">{selected.item.event_date}</strong></div>
                    <div><span className="text-slate-500">الدقة:</span> <strong>{selected.item.location_accuracy || '—'}</strong></div>
                    <div className="col-span-2"><span className="text-slate-500">المكان:</span> <strong>{[selected.item.governorate, selected.item.district, selected.item.village].filter(Boolean).join(' / ') || 'إدلب'}</strong></div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => handleCopyCoords(selected.item.geom_lat, selected.item.geom_lng)}>
                      <Copy className="h-3.5 w-3.5" /> نسخ الإحداثية
                    </Button>
                    <a className="flex-1" href={`https://www.google.com/maps?q=${selected.item.geom_lat},${selected.item.geom_lng}`} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="outline" className="w-full"><ExternalLink className="h-3.5 w-3.5" /> Google Maps</Button>
                    </a>
                  </div>
                  {selected.item.participants_summary ? (
                    <div className="flex flex-wrap gap-1.5">
                      {selected.item.participants_summary.split('،').map((raw) => {
                        const name = raw.trim();
                        const m = targetByCode.get(name);
                        return m ? (
                          <button key={name} type="button" onClick={() => { setSelected({ kind: 'target', item: m }); flyToPoint(m.geom_lat, m.geom_lng, 13); }} className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 font-bold text-rose-800 hover:bg-rose-100 cursor-pointer">
                            <MapPin className="h-3 w-3" /> {name}
                          </button>
                        ) : <Badge key={name}>{name}</Badge>;
                      })}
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
                  </div>
                  <Button size="sm" onClick={() => flyToTrack(selected.item)}>
                    <Compass className="h-3.5 w-3.5" /> تكبير على المسار كاملاً
                  </Button>
                  {selected.item.driver_person_id && targetById.get(selected.item.driver_person_id) ? (
                    <Button size="sm" variant="outline" onClick={() => { const t = targetById.get(selected.item.driver_person_id!)!; setSelected({ kind: 'target', item: t }); flyToPoint(t.geom_lat, t.geom_lng, 13); }}>
                      <Target className="h-3.5 w-3.5" /> موقع السائق: {selected.item.driver_name}
                    </Button>
                  ) : null}
                </>
              ) : null}
            </div>
          </motion.aside>
        ) : null}
      </AnimatePresence>

      {/* FLOATING BOTTOM-START DOCK: 7-Basemap Switcher + Quick Layer Tools */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        className="fixed inset-x-2.5 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-[450] flex flex-wrap items-end gap-1.5 sm:gap-2 md:inset-x-auto md:bottom-4 md:start-3"
      >
        <div className="relative flex max-w-full items-center gap-1 rounded-2xl border border-white/20 bg-slate-900/92 p-1 text-white shadow-[0_12px_36px_rgba(15,23,42,0.35)] backdrop-blur-xl">
          <motion.button
            whileTap={{ scale: 0.9 }}
            type="button"
            onClick={() => cycleBasemap(-1)}
            className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-white/15 md:w-7 cursor-pointer"
            title="الخريطة السابقة"
            aria-label="الخريطة السابقة"
          >
            <ChevronRight className="h-4 w-4" />
          </motion.button>
          <button
            type="button"
            onClick={() => setLayersOpen((o) => !o)}
            className="flex min-w-0 items-center gap-2 overflow-hidden rounded-xl px-2 py-1 transition-colors hover:bg-white/10 cursor-pointer"
            aria-label="تبديل نوع الخريطة والطبقات"
          >
            <AnimatePresence mode="wait">
              <motion.span
                key={currentBm.id}
                initial={{ opacity: 0, scale: 0.85, rotate: -6 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.85, rotate: 6 }}
                transition={{ duration: 0.2 }}
                className={`h-9 w-9 shrink-0 rounded-lg border border-white/40 bg-gradient-to-br ${currentBm.swatch} shadow-inner`}
              />
            </AnimatePresence>
            <AnimatePresence mode="wait">
              <motion.div
                key={`lbl-${currentBm.id}`}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                transition={{ duration: 0.18 }}
                className="min-w-0 text-start leading-tight"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
                  <span className="truncate">{currentBm.label}</span>
                  <span className="shrink-0 rounded bg-white/15 px-1 py-0.5 text-[9px] font-bold tabular-nums text-amber-300">
                    {currentBmIndex + 1}/{BASEMAPS.length}
                  </span>
                </div>
                <div className="truncate text-[9.5px] text-slate-300">{currentBm.sub}</div>
              </motion.div>
            </AnimatePresence>
          </button>
          <motion.button
            whileTap={{ scale: 0.9 }}
            type="button"
            onClick={() => cycleBasemap(1)}
            className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-white/15 md:w-7 cursor-pointer"
            title="الخريطة التالية"
            aria-label="الخريطة التالية"
          >
            <ChevronLeft className="h-4 w-4" />
          </motion.button>

          <AnimatePresence>
            {layersOpen ? (
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                className="gis-scroll absolute bottom-[62px] start-0 max-h-[60dvh] w-[min(21.5rem,calc(100vw-1.25rem))] overflow-y-auto rounded-2xl border border-slate-200/90 bg-white/98 p-3 text-slate-900 shadow-2xl backdrop-blur-xl sm:p-3.5 dark:border-slate-700 dark:bg-slate-900/98 dark:text-slate-100"
              >
                <div className="mb-2 flex items-center justify-between text-xs font-extrabold">
                  <span>أنواع الخرائط (7 أنماط متسلسلة)</span>
                  <span className="text-[10px] font-normal text-slate-400">اضغط للتبديل</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {BASEMAPS.map((bm) => {
                    const active = ui.basemap === bm.id;
                    return (
                      <button
                        key={bm.id}
                        type="button"
                        onClick={() => ui.setBasemap(bm.id)}
                        className={cn(
                          'relative flex flex-col items-center gap-1 rounded-xl border p-1.5 text-[10px] font-bold transition-all cursor-pointer',
                          active
                            ? 'border-amber-500 bg-amber-50 text-amber-950 dark:bg-amber-500/20 dark:text-amber-200'
                            : 'border-slate-200 hover:border-slate-400 dark:border-slate-700',
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="active-bm-ring"
                            className="absolute inset-0 rounded-xl ring-2 ring-amber-500"
                          />
                        ) : null}
                        <span className={`h-8 w-full rounded-lg bg-gradient-to-br ${bm.swatch} shadow-inner`} />
                        <span className="truncate">{bm.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 border-t border-slate-200 pt-2.5 dark:border-slate-700">
                  <div className="mb-1.5 text-[11px] font-extrabold">إظهار التسميات والتحليلات</div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant={ui.showTargetLabels ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showTargetLabels')}><Tag className="h-3 w-3" /> مواقع</Button>
                    <Button size="sm" variant={ui.showEventLabels ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showEventLabels')}><Tag className="h-3 w-3" /> أحداث</Button>
                    <Button size="sm" variant={ui.showTrackLabels ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showTrackLabels')}><Tag className="h-3 w-3" /> مسارات</Button>
                    <Button size="sm" variant={ui.showDatesInLabels ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showDatesInLabels')}><Calendar className="h-3 w-3" /> التواريخ</Button>
                    <Button size="sm" variant={ui.showCellZones ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showCellZones')}><Layers className="h-3 w-3" /> الخلايا</Button>
                    <Button size="sm" variant={ui.showTargetHeat ? 'subtle' : 'outline'} onClick={() => ui.toggleLayer('showTargetHeat')}><Flame className="h-3 w-3" /> حرارة أهداف</Button>
                    <Button size="sm" variant={ui.showEventHeat ? 'subtle' : 'outline'} onClick={() => ui.toggleLayer('showEventHeat')}><Flame className="h-3 w-3" /> حرارة أحداث</Button>
                    <Button size="sm" variant={ui.showTrackArrows ? 'default' : 'outline'} onClick={() => ui.toggleLayer('showTrackArrows')}>الأسهم</Button>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Sleek Unified Quick Tools Capsule */}
        <div className="gis-scroll inline-flex h-[52px] max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-white/80 bg-white/92 p-1.5 shadow-[0_12px_36px_rgba(15,23,42,0.16)] backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/92">
          <button
            type="button"
            onClick={() => setTimelineOpen((o) => !o)}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-bold transition-colors cursor-pointer',
              timelineOpen
                ? 'bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950'
                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800',
            )}
            title="تشغيل الخط الزمني"
          >
            <Clock className="h-4 w-4 text-amber-500" />
            <span className="hidden sm:inline">الخط الزمني</span>
          </button>
          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700" />
          <button
            type="button"
            onClick={toggleAllLabels}
            className={cn(
              'inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold transition-colors cursor-pointer',
              anyLabelsOn
                ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-300/60 dark:bg-amber-500/20 dark:text-amber-200'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800',
            )}
            title="إظهار أو إخفاء جميع التسميات"
          >
            <Tag className="h-3.5 w-3.5" />
            <span className="hidden md:inline">التسميات</span>
          </button>
          <button
            type="button"
            onClick={() => ui.toggleLayer('showDatesInLabels')}
            className={cn(
              'inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold transition-colors cursor-pointer',
              ui.showDatesInLabels
                ? 'bg-sky-50 text-sky-900 ring-1 ring-sky-300/60 dark:bg-sky-500/20 dark:text-sky-200'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800',
            )}
            title="إظهار أو إخفاء التواريخ داخل التسميات"
          >
            <Calendar className="h-3.5 w-3.5" />
            <span className="hidden md:inline">التواريخ</span>
          </button>
          <button
            type="button"
            onClick={() => ui.toggleLayer('showCellZones')}
            className={cn(
              'inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold transition-colors cursor-pointer',
              ui.showCellZones
                ? 'bg-violet-50 text-violet-900 ring-1 ring-violet-300/60 dark:bg-violet-500/20 dark:text-violet-200'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800',
            )}
            title="نطاقات الخلايا"
          >
            <Layers className="h-3.5 w-3.5" />
            <span className="hidden md:inline">الخلايا</span>
          </button>
        </div>

        {focusedPerson ? (
          <motion.button
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            type="button"
            onClick={() => setFocusedPerson(null)}
            className="inline-flex h-[52px] items-center gap-1.5 rounded-2xl bg-amber-400 px-3.5 text-xs font-extrabold text-slate-950 shadow-xl cursor-pointer"
          >
            <X className="h-3.5 w-3.5" /> إلغاء تركيز: {focusedPerson.code}
          </motion.button>
        ) : null}
      </motion.div>

      {/* Collapsible Timeline Slider (stacked cleanly above bottom dock on mobile) */}
      <AnimatePresence>
        {timelineOpen ? (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18 }}
            className="fixed bottom-[calc(8.25rem+env(safe-area-inset-bottom))] left-1/2 z-[460] flex w-[calc(100vw-1.25rem)] max-w-lg -translate-x-1/2 items-center gap-2 rounded-full border border-slate-200 bg-white/98 px-3 py-2 shadow-2xl backdrop-blur-xl sm:bottom-[calc(4.75rem+env(safe-area-inset-bottom))] sm:px-4 md:bottom-4 dark:border-slate-700 dark:bg-slate-900/98"
          >
            <Button size="sm" onClick={() => setIsPlaying((p) => !p)}>
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </Button>
            <input
              type="range"
              min={0}
              max={Math.max(0, sortedDates.length - 1)}
              value={dateIndex}
              onChange={(e) => { setIsPlaying(false); setTimelineLimit(sortedDates[Number(e.target.value)] || ''); }}
              className="flex-1 accent-amber-500"
            />
            <Badge tone="amber" dir="ltr">{activeTimelineLimit}</Badge>
            <button type="button" onClick={() => { setIsPlaying(false); setTimelineOpen(false); }} className="text-slate-400 hover:text-slate-700 cursor-pointer" aria-label="إغلاق الخط الزمني">
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* FLOATING ZOOM/VIEW CONTROLS: Upper-end on phones (zero bottom dock overlap), bottom-end on md+ */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.36, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
        className="fixed end-2.5 top-[calc(7.6rem+env(safe-area-inset-top))] z-[450] flex items-end gap-2 md:bottom-6 md:end-3 md:top-auto"
      >
        <div className="hidden items-center gap-1.5 rounded-full border border-white/80 bg-white/88 px-3 py-1.5 text-[10.5px] font-extrabold text-slate-800 shadow-lg backdrop-blur-md md:flex dark:border-slate-700/80 dark:bg-slate-900/88 dark:text-slate-100">
          <span className="gis-live-dot h-2 w-2 rounded-full bg-amber-500" />
          <span>خالد نظم المعلومات الجغرافية (GIS)</span>
          <span className="text-slate-400">·</span>
          <span className="font-mono text-[9.5px] text-slate-500" dir="ltr">WGS 84</span>
        </div>

        <div className="flex flex-col items-center rounded-2xl border border-white/80 bg-white/92 p-1 shadow-[0_12px_32px_rgba(15,23,42,0.18)] backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/92">
          <motion.button whileTap={{ scale: 0.88 }} type="button" onClick={() => mapRef.current?.zoomIn()} className="flex h-10 w-10 items-center justify-center rounded-xl transition-colors hover:bg-slate-100 md:h-8 md:w-8 dark:hover:bg-slate-800 cursor-pointer" aria-label="تكبير" title="تكبير"><Plus className="h-4 w-4" /></motion.button>
          <div className="my-0.5 text-[9.5px] font-extrabold tabular-nums text-slate-400" dir="ltr">Z{zoom}</div>
          <motion.button whileTap={{ scale: 0.88 }} type="button" onClick={() => mapRef.current?.zoomOut()} className="flex h-10 w-10 items-center justify-center rounded-xl transition-colors hover:bg-slate-100 md:h-8 md:w-8 dark:hover:bg-slate-800 cursor-pointer" aria-label="تصغير" title="تصغير"><Minus className="h-4 w-4" /></motion.button>
          <div className="my-1 h-px w-5 bg-slate-200 dark:bg-slate-700" />
          <motion.button whileTap={{ scale: 0.88 }} type="button" onClick={() => mapRef.current?.flyTo([36.02, 36.75], 10, { duration: 0.7 })} className="flex h-10 w-10 items-center justify-center rounded-xl transition-colors hover:bg-rose-50 md:h-8 md:w-8 dark:hover:bg-rose-500/15 cursor-pointer" title="التركيز على إدلب" aria-label="التركيز على إدلب"><Crosshair className="h-4 w-4 text-rose-600" /></motion.button>
          <motion.button whileTap={{ scale: 0.88 }} type="button" onClick={() => mapRef.current?.flyTo([35.0, 38.5], 7, { duration: 0.8 })} className="flex h-10 w-10 items-center justify-center rounded-xl transition-colors hover:bg-sky-50 md:h-8 md:w-8 dark:hover:bg-sky-500/15 cursor-pointer" title="سوريا كاملة" aria-label="سوريا كاملة"><Compass className="h-4 w-4 text-sky-600" /></motion.button>
        </div>
      </motion.div>

      {/* MENU DRAWER */}
      <AnimatePresence>
        {menuOpen ? (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenuOpen(false)} className="fixed inset-0 z-[600] bg-slate-950/45 backdrop-blur-xs" />
            <motion.nav
              initial={{ x: ui.dir === 'rtl' ? 320 : -320 }}
              animate={{ x: 0 }}
              exit={{ x: ui.dir === 'rtl' ? 320 : -320 }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="fixed inset-y-0 start-0 z-[610] flex w-[min(18rem,calc(100vw-2.5rem))] flex-col bg-white pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-2xl dark:bg-slate-900"
            >
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 p-4 text-white dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 shadow-md">
                    <Compass className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold leading-tight">خالد نظم المعلومات الجغرافية</div>
                    <div className="text-[10.5px] font-semibold text-amber-400">(GIS) · الأطلس التفاعلي</div>
                  </div>
                </div>
                <button type="button" onClick={() => setMenuOpen(false)} className="rounded-full bg-white/10 p-1.5 text-white hover:bg-white/20 cursor-pointer" aria-label="إغلاق القائمة"><X className="h-4 w-4" /></button>
              </div>
              <div className="flex-1 space-y-1 p-3 text-sm font-semibold">
                <Link to="/import" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg bg-amber-50 px-3 py-2.5 text-amber-900 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300">
                  <Upload className="h-4 w-4" /> استيراد ومزامنة الجداول
                </Link>
                <Link to="/dashboard" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"><LayoutDashboard className="h-4 w-4" /> لوحة الإحصاءات</Link>
                <Link to="/targets" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"><Users className="h-4 w-4" /> جدول الأهداف والمواقع</Link>
                <Link to="/events" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"><Calendar className="h-4 w-4" /> جدول الأحداث واللقاءات</Link>
                <Link to="/tracks" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"><RouteIcon className="h-4 w-4" /> جدول المسارات</Link>
                <Link to="/cells" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"><Layers className="h-4 w-4" /> الخلايا والنطاقات</Link>
                <Link to="/qa" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"><Star className="h-4 w-4" /> جودة البيانات (QA)</Link>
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
                      try {
                        await logout();
                        setMenuOpen(false);
                        toast.success('تم تسجيل الخروج');
                      } catch {
                        toast.error('تعذر تسجيل الخروج — تحقق من الاتصال');
                      }
                    }}
                  >
                    <LogOut className="h-4 w-4" /> تسجيل الخروج ({user.name})
                  </Button>
                ) : null}
                <div className="pt-1 text-center text-[10px] font-semibold text-slate-400">
                  © 2026 خالد نظم المعلومات الجغرافية (GIS)
                </div>
              </div>
            </motion.nav>
          </>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
