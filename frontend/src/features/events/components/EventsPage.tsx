import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import { useEvents } from '@/features/gis/hooks/useGisData';
import { Badge, Button, Card, Input, Select, Skeleton } from '@/components/ui/primitives';
import { exportToCsv } from '@/lib/utils';

export function EventsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { data, isLoading } = useEvents({
    page,
    limit: 25,
    search: search || undefined,
    type: type !== 'all' ? type : undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">الأحداث واللقاءات</h1>
          <p className="text-xs text-slate-500">إجمالي النتائج: {data?.pagination.total ?? 0}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            data?.items &&
            exportToCsv(data.items as unknown as Record<string, unknown>[], 'events_page.csv')
          }
        >
          <Download className="h-3.5 w-3.5" /> تصدير CSV
        </Button>
      </div>

      <Card className="grid grid-cols-1 gap-2 p-3 sm:flex sm:flex-wrap sm:items-center">
        <div className="relative w-full min-w-0 sm:min-w-[200px] sm:flex-1">
          <Search className="absolute start-3 top-3 h-4 w-4 text-slate-400 sm:top-2.5" />
          <Input
            className="ps-9"
            placeholder="بحث باسم الحدث أو المشاركين أو المنطقة..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          className="w-full sm:w-auto"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">الكل</option>
          <option value="لقاء">لقاء</option>
          <option value="استلام">استلام</option>
        </Select>
        <Input type="date" className="w-full sm:w-40" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} aria-label="من تاريخ" />
        <Input type="date" className="w-full sm:w-40" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} aria-label="إلى تاريخ" />
      </Card>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : (
          <>
            {/* Mobile stacked cards (< 640px) */}
            <div className="divide-y divide-slate-200 sm:hidden dark:divide-slate-800">
              {(data?.items ?? []).length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-slate-500">
                  لا توجد أحداث مطابقة للبحث أو النطاق الزمني الحالي.
                  {(search || type !== 'all' || dateFrom || dateTo) ? (
                    <button
                      type="button"
                      onClick={() => { setSearch(''); setType('all'); setDateFrom(''); setDateTo(''); setPage(1); }}
                      className="ms-2 font-bold text-amber-600 hover:underline cursor-pointer"
                    >
                      مسح الفلاتر
                    </button>
                  ) : null}
                </div>
              ) : (
                (data?.items ?? []).map((e, i) => (
                  <div key={`${e.event_id}-${i}`} className="space-y-2 p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 break-words font-extrabold text-slate-900 dark:text-slate-100">
                        #{e.event_id} · {e.event_title}
                      </div>
                      <Badge tone={e.event_type === 'استلام' ? 'amber' : 'purple'}>{e.event_type}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                      <span>{e.district || '—'} / {e.village || '—'}</span>
                      <span className="font-mono" dir="ltr">{e.event_date}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span>المشاركون: <strong>{e.linked_persons_count}</strong></span>
                      <span>الدقة: <strong>{e.location_accuracy || '—'}</strong></span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Tablet/Desktop table (>= 640px) */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[640px] text-start text-xs">
                <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3 text-start">#</th>
                    <th className="px-4 py-3 text-start">عنوان الحدث</th>
                    <th className="whitespace-nowrap px-4 py-3 text-start">النوع</th>
                    <th className="whitespace-nowrap px-4 py-3 text-start">التاريخ</th>
                    <th className="px-4 py-3 text-start">المنطقة / القرية</th>
                    <th className="whitespace-nowrap px-4 py-3 text-start">المشاركون</th>
                    <th className="whitespace-nowrap px-4 py-3 text-start">الدقة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(data?.items ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-500">
                        لا توجد أحداث مطابقة للبحث أو النطاق الزمني الحالي.
                        {(search || type !== 'all' || dateFrom || dateTo) ? (
                          <button
                            type="button"
                            onClick={() => { setSearch(''); setType('all'); setDateFrom(''); setDateTo(''); setPage(1); }}
                            className="ms-2 font-bold text-amber-600 hover:underline cursor-pointer"
                          >
                            مسح الفلاتر
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ) : (
                    (data?.items ?? []).map((e, i) => (
                      <tr key={`${e.event_id}-${i}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono">{e.event_id}</td>
                        <td className="px-4 py-2.5 font-bold">{e.event_title}</td>
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <Badge tone={e.event_type === 'استلام' ? 'amber' : 'purple'}>{e.event_type}</Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono" dir="ltr">{e.event_date}</td>
                        <td className="px-4 py-2.5">{e.district || '—'} / {e.village || '—'}</td>
                        <td className="whitespace-nowrap px-4 py-2.5">{e.linked_persons_count}</td>
                        <td className="whitespace-nowrap px-4 py-2.5">{e.location_accuracy || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
        {data ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-800">
            <span>صفحة {data.pagination.page} من {data.pagination.totalPages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>السابق</Button>
              <Button size="sm" variant="outline" disabled={page >= data.pagination.totalPages} onClick={() => setPage((p) => p + 1)}>التالي</Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
