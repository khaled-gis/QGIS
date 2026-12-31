import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import { useTracks } from '@/features/gis/hooks/useGisData';
import { Badge, Button, Card, Input, Select, Skeleton } from '@/components/ui/primitives';
import { exportToCsv } from '@/lib/utils';

export function TracksPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('all');

  const { data, isLoading } = useTracks({
    page,
    limit: 25,
    search: search || undefined,
    mode: mode !== 'all' ? mode : undefined,
    sortBy: 'calc_length_km',
    sortOrder: 'desc',
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">المسارات والحركة</h1>
          <p className="text-xs text-slate-500">إجمالي النتائج: {data?.pagination.total ?? 0}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            data?.items &&
            exportToCsv(
              data.items.map(({ geometry: _g, ...rest }) => {
                void _g;
                return rest;
              }),
              'tracks_page.csv',
            )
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
            placeholder="بحث باسم السائق، نقطة الانطلاق، نقطة الوصول..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <Select value={mode} onChange={(e) => { setMode(e.target.value); setPage(1); }}>
          <option value="all">كل الوسائل</option>
          <option value="سيارة">سيارة</option>
          <option value="دراجة نارية">دراجة نارية</option>
        </Select>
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
                  <th className="px-4 py-3 text-start">السائق / الهدف</th>
                  <th className="px-4 py-3 text-start">الانطلاق ← الوصول</th>
                  <th className="px-4 py-3 text-start">الوسيلة</th>
                  <th className="px-4 py-3 text-start">الطول</th>
                  <th className="px-4 py-3 text-start">التاريخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(data?.items ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-500">
                      لا توجد مسارات مطابقة للبحث الحالي.
                      {(search || mode !== 'all') ? (
                        <button
                          type="button"
                          onClick={() => { setSearch(''); setMode('all'); setPage(1); }}
                          className="ms-2 font-bold text-amber-600 hover:underline cursor-pointer"
                        >
                          مسح الفلاتر
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ) : (
                  (data?.items ?? []).map((tr) => (
                    <tr key={tr.track_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono">{tr.track_id}</td>
                      <td className="px-4 py-2.5 font-bold">{tr.driver_name || '—'}</td>
                      <td className="px-4 py-2.5">{tr.starting_point || '—'} ← {tr.arrival_point || '—'}</td>
                      <td className="px-4 py-2.5">{tr.mode_transport || '—'}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone={tr.calc_length_km > 100 ? 'red' : tr.calc_length_km >= 30 ? 'amber' : 'blue'}>
                          {tr.calc_length_km} كم
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 font-mono" dir="ltr">{tr.track_date}</td>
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
