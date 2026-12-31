import {
  Activity,
  AlertTriangle,
  CalendarClock,
  Link2,
  MapPin,
  Route,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAnalyticsSummary } from '@/features/gis/hooks/useGisData';
import { Badge, Button, Card, Skeleton, StatusBadge } from '@/components/ui/primitives';
import { formatNumber } from '@/lib/utils';

const STATUS_COLORS = ['#b91c1c', '#64748b', '#d97706', '#1e3a8a', '#0f766e', '#94a3b8'];

export function DashboardPage() {
  const { data, isLoading, error } = useAnalyticsSummary();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card className="p-8 text-center text-rose-600">
        تعذر تحميل مؤشرات لوحة القيادة. تأكد من تشغيل خادم الـ API.
      </Card>
    );
  }

  const kpis = [
    { label: 'إجمالي الأهداف', value: formatNumber(data.totals.targets), icon: Users, color: 'text-slate-900 dark:text-white' },
    { label: 'أهداف نشطة', value: formatNumber(data.totals.activeTargets), icon: Activity, color: 'text-rose-600 dark:text-rose-400' },
    { label: 'الأحداث واللقاءات', value: formatNumber(data.totals.events), icon: CalendarClock, color: 'text-violet-600 dark:text-violet-400' },
    { label: 'المسارات الموثقة', value: formatNumber(data.totals.tracks), icon: Route, color: 'text-sky-600 dark:text-sky-400' },
    { label: 'مجموع المسافات', value: `${formatNumber(data.totals.totalTrackKm, 0)} كم`, icon: MapPin, color: 'text-amber-600 dark:text-amber-400' },
    { label: 'إجمالي الروابط', value: formatNumber(data.totals.links), icon: Link2, color: 'text-emerald-600 dark:text-emerald-400' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold sm:text-2xl">لوحة القيادة التحليلية</h1>
          <p className="text-xs text-slate-500 sm:text-sm dark:text-slate-400">
            الفترة الزمنية: <span dir="ltr">{data.dateRange.minDate}</span> ←{' '}
            <span dir="ltr">{data.dateRange.maxDate}</span> · بنود المراجعة (QA):{' '}
            <strong className="text-amber-600">{data.totals.qaIssues}</strong>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/map">
            <Button>فتح الخريطة التفاعلية</Button>
          </Link>
          <Link to="/qa">
            <Button variant="outline">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              مراجعة QA
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
        {kpis.map((k, idx) => {
          const Icon = k.icon;
          return (
            <motion.div
              key={k.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              className="min-w-0"
            >
              <Card className="h-full min-w-0 p-3.5 transition-shadow hover:shadow-md sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 break-words text-[11px] font-semibold text-slate-500 sm:text-xs dark:text-slate-400">
                    {k.label}
                  </span>
                  <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                </div>
                <div className={`mt-2 break-words text-lg font-extrabold tabular-nums sm:text-2xl ${k.color}`}>{k.value}</div>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Timeline + Status */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="min-w-0 p-3.5 sm:p-4 lg:col-span-2">
          <h2 className="mb-3 text-sm font-bold">التسلسل الزمني للأحداث والمسارات</h2>
          <div className="h-60 w-full sm:h-72" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.timeline}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                <YAxis tick={{ fontSize: 10 }} width={32} />
                <Tooltip />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="events"
                  name="الأحداث"
                  stroke="#7c3aed"
                  fill="#7c3aed"
                  fillOpacity={0.22}
                />
                <Area
                  type="monotone"
                  dataKey="tracks"
                  name="المسارات"
                  stroke="#0284c7"
                  fill="#0284c7"
                  fillOpacity={0.22}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="min-w-0 p-3.5 sm:p-4">
          <h2 className="mb-3 text-sm font-bold">توزيع الأهداف حسب الحالة</h2>
          <div className="h-64 w-full sm:h-72" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.targetsByStatus}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {data.targetsByStatus.map((entry, idx) => (
                    <Cell key={entry.name} fill={STATUS_COLORS[idx % STATUS_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Districts + Cells */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0 p-3.5 sm:p-4">
          <h2 className="mb-3 text-sm font-bold">الأحداث حسب المنطقة</h2>
          <div className="h-60 w-full sm:h-64" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.eventsByDistrict}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={46} />
                <YAxis tick={{ fontSize: 10 }} width={30} />
                <Tooltip />
                <Bar dataKey="value" name="عدد الأحداث" fill="#6d28d9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="min-w-0 p-3.5 sm:p-4">
          <h2 className="mb-3 text-sm font-bold">أنشط الخلايا (حسب إجمالي الروابط)</h2>
          <div className="h-60 w-full sm:h-64" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.topCells.slice(0, 7)}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                <XAxis dataKey="affiliated_cell" tick={{ fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={46} />
                <YAxis tick={{ fontSize: 10 }} width={30} />
                <Tooltip />
                <Bar dataKey="total_links" name="الروابط" fill="#b91c1c" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Top Targets Table */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-bold">أعلى 10 أهداف نشاطاً وارتباطاً</h2>
          <Link to="/targets" className="text-xs font-bold text-amber-600 hover:underline">
            عرض الكل ←
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
              <tr>
                <th className="px-4 py-2.5 text-start">الرمز / الاسم</th>
                <th className="px-4 py-2.5 text-start">الحالة</th>
                <th className="px-4 py-2.5 text-start">الدور</th>
                <th className="px-4 py-2.5 text-start">الخلية</th>
                <th className="px-4 py-2.5 text-start">أحداث</th>
                <th className="px-4 py-2.5 text-start">مسارات</th>
                <th className="px-4 py-2.5 text-start">الإجمالي</th>
                <th className="px-4 py-2.5 text-start">آخر نشاط</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.topTargets.map((t) => (
                <tr key={t.person_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-bold">
                    <Link to={`/targets/${t.person_id}`} className="text-sky-700 hover:underline dark:text-sky-400">
                      {t.full_name || t.code}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={t.target_status} />
                  </td>
                  <td className="px-4 py-2.5 text-xs">{t.role}</td>
                  <td className="px-4 py-2.5 text-xs">{t.affiliated_cell || '—'}</td>
                  <td className="px-4 py-2.5">{t.actual_event_links}</td>
                  <td className="px-4 py-2.5">{t.actual_track_links}</td>
                  <td className="px-4 py-2.5">
                    <Badge tone="amber">{t.actual_total_links}</Badge>
                  </td>
                  <td className="px-4 py-2.5 text-xs" dir="ltr">
                    {t.last_activity_date || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
