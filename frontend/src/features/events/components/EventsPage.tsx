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

      <Card className="flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute start-3 top-2.5 h-4 w-4 text-slate-400" />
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
        <Input type="date" className="w-40" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} />
        <Input type="date" className="w-40" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} />
      </Card>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 text-start">#</th>
                  <th className="px-4 py-3 text-start">عنوان الحدث</th>
                  <th className="px-4 py-3 text-start">النوع</th>
                  <th className="px-4 py-3 text-start">التاريخ</th>
                  <th className="px-4 py-3 text-start">المنطقة / القرية</th>
                  <th className="px-4 py-3 text-start">المشاركون</th>
                  <th className="px-4 py-3 text-start">الدقة</th>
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
                      <td className="px-4 py-2.5 font-mono">{e.event_id}</td>
                      <td className="px-4 py-2.5 font-bold">{e.event_title}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone={e.event_type === 'استلام' ? 'amber' : 'purple'}>{e.event_type}</Badge>
                      </td>
                      <td className="px-4 py-2.5 font-mono" dir="ltr">{e.event_date}</td>
                      <td className="px-4 py-2.5">{e.district || '—'} / {e.village || '—'}</td>
                      <td className="px-4 py-2.5">{e.linked_persons_count}</td>
                      <td className="px-4 py-2.5">{e.location_accuracy || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
        {data ? (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-800">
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
