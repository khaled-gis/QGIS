import { ArrowRight, Calendar, MapPin, Printer, Route } from 'lucide-react';
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from 'react-leaflet';
import { Link, useParams } from 'react-router-dom';
import { useTargetDetail } from '@/features/gis/hooks/useGisData';
import { Badge, Button, Card, Skeleton, StatusBadge } from '@/components/ui/primitives';

export function TargetDetailPage() {
  const { id } = useParams();
  const personId = Number(id);
  const { data, isLoading, error } = useTargetDetail(personId);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return <Card className="p-8 text-center text-rose-600">الهدف غير موجود.</Card>;
  }

  const { target, events, tracks } = data;

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link to="/targets">
          <Button variant="outline" size="sm">
            <ArrowRight className="h-4 w-4" /> العودة لقائمة الأهداف
          </Button>
        </Link>
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> طباعة بطاقة الهدف
        </Button>
      </div>

      {/* Atlas-style Profile Header */}
      <Card className="overflow-hidden border-2 border-slate-800 bg-[#fcfbf7] dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 p-4 text-white sm:p-5">
          <div className="min-w-0">
            <div className="text-xs text-amber-400">بطاقة هدف تفصيلية · معرّف #{target.person_id}</div>
            <h1 className="mt-1 break-words text-xl font-extrabold sm:text-2xl">{target.full_name || target.code}</h1>
            <p className="mt-1 break-words text-xs text-slate-300">
              الدور: {target.role} · الجنسية: {target.nationality || '—'} · الخلية:{' '}
              {target.affiliated_cell || 'بدون خلية'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={target.target_status} />
            <Badge tone="amber">{target.actual_total_links} رابط فعلي</Badge>
            <Badge tone="purple">{target.actual_event_links} حدث</Badge>
            <Badge tone="blue">{target.actual_track_links} مسار</Badge>
            {target.last_activity_date ? (
              <Badge tone="green" dir="ltr">آخر نشاط: {target.last_activity_date}</Badge>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 p-3.5 sm:p-4 lg:grid-cols-5">
          <div className="h-64 min-w-0 overflow-hidden rounded-lg border border-slate-300 sm:h-80 lg:col-span-3 dark:border-slate-700">
            <MapContainer
              key={target.person_id}
              center={[target.geom_lat, target.geom_lng]}
              zoom={11}
              className="h-full w-full"
            >
              <TileLayer
                attribution="&copy; OpenStreetMap"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {tracks.map((tr) => {
                const pos =
                  tr.geometry.type === 'LineString'
                    ? [tr.geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number])]
                    : tr.geometry.coordinates.map((l) => l.map(([lng, lat]) => [lat, lng] as [number, number]));
                return (
                  <Polyline key={tr.track_id} positions={pos} pathOptions={{ color: '#0284c7', weight: 3 }}>
                    <Tooltip>مسار #{tr.track_id} · {tr.track_date} ({tr.calc_length_km} كم)</Tooltip>
                  </Polyline>
                );
              })}
              {events.map((ev, idx) => (
                <CircleMarker
                  key={`${ev.event_id}-${idx}`}
                  center={[ev.geom_lat, ev.geom_lng]}
                  radius={6}
                  pathOptions={{ fillColor: ev.event_type === 'استلام' ? '#eab308' : '#6d28d9', color: '#fff', weight: 1.5, fillOpacity: 0.95 }}
                >
                  <Tooltip>{ev.event_title} · {ev.event_date}</Tooltip>
                </CircleMarker>
              ))}
              <CircleMarker
                center={[target.geom_lat, target.geom_lng]}
                radius={12}
                pathOptions={{ fillColor: '#f59e0b', fillOpacity: 0.3, color: '#b45309', weight: 3 }}
              />
              <CircleMarker
                center={[target.geom_lat, target.geom_lng]}
                radius={6}
                pathOptions={{ fillColor: '#b91c1c', fillOpacity: 1, color: '#fff', weight: 2 }}
              >
                <Tooltip permanent direction="top">
                  موقع: {target.code} {target.last_activity_date ? `· ${target.last_activity_date}` : ''}
                </Tooltip>
              </CircleMarker>
            </MapContainer>
          </div>

          <div className="min-w-0 space-y-3 lg:col-span-2">
            <Card className="p-3">
              <h3 className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-rose-600" /> الموقع الجغرافي
              </h3>
              <p className="break-words text-xs text-slate-600 dark:text-slate-300">
                {target.governorate_residence || ''} / {target.district || '—'} /{' '}
                {target.sub_district || '—'} / {target.village || '—'}
              </p>
              <p className="mt-1 break-all font-mono text-[11px] text-slate-500" dir="ltr">
                {target.latitude.toFixed(5)}°N, {target.longitude.toFixed(5)}°E ({target.coordinate_accuracy || '—'})
              </p>
            </Card>

            <Card className="max-h-56 overflow-y-auto p-3">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-violet-700 dark:text-violet-400">
                <Calendar className="h-3.5 w-3.5" /> الأحداث المرتبطة ({events.length})
              </h3>
              {events.length === 0 ? (
                <p className="text-xs text-slate-500">لا توجد أحداث مرتبطة.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {events.map((ev, idx) => (
                    <li key={`${ev.event_id}-${idx}`} className="rounded bg-violet-50/70 p-1.5 dark:bg-violet-500/10">
                      <div className="font-bold">{ev.event_title}</div>
                      <div className="text-[11px] text-slate-500">
                        ح#{ev.event_id} · <span dir="ltr">{ev.event_date}</span> · {ev.district || '—'}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-sky-700 dark:text-sky-400">
          <Route className="h-4 w-4" /> المسارات المرتبطة ({tracks.length})
        </h3>
        {tracks.length === 0 ? (
          <p className="text-xs text-slate-500">لا توجد مسارات مرتبطة.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {tracks.map((tr) => (
              <div key={tr.track_id} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-sky-700 dark:text-sky-400">مسار #{tr.track_id}</span>
                  <span className="font-mono text-[11px] text-slate-500" dir="ltr">{tr.track_date}</span>
                </div>
                <div className="mt-1">من: {tr.starting_point || '—'} ← إلى: {tr.arrival_point || '—'}</div>
                <div className="mt-1 text-slate-500">
                  {tr.mode_transport || '—'} · <strong>{tr.calc_length_km} كم</strong>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
