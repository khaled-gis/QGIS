import { useMemo, useState } from 'react';
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { zodResolver } from '@hookform/resolvers/zod';
import { Download, Plus, Search } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { useCreateTarget, useTargets } from '@/features/gis/hooks/useGisData';
import { Badge, Button, Card, Dialog, Input, Select, Skeleton, StatusBadge } from '@/components/ui/primitives';
import { exportToCsv } from '@/lib/utils';
import type { TargetRecord } from '@/types/gis';

const targetFormSchema = z.object({
  person_id: z.coerce.number().int().positive(),
  code: z.string().min(1, 'مطلوب'),
  full_name: z.string().optional(),
  nationality: z.string().optional(),
  district: z.string().optional(),
  role: z.string().default('عنصر تنفيذي'),
  target_status: z.string().default('نشط'),
  affiliated_cell: z.string().optional(),
  longitude: z.coerce.number().min(34).max(43),
  latitude: z.coerce.number().min(32).max(38),
  last_activity_date: z.string().optional(),
});

type TargetFormValues = z.infer<typeof targetFormSchema>;

export function TargetsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [openAdd, setOpenAdd] = useState(false);

  const { data, isLoading } = useTargets({
    page,
    limit: 20,
    search: search || undefined,
    status: status !== 'all' ? status : undefined,
    sortBy: 'actual_total_links',
    sortOrder: 'desc',
  });

  const createMut = useCreateTarget();
  const { register, handleSubmit, reset, formState: { errors } } = useForm<TargetFormValues>({
    resolver: zodResolver(targetFormSchema),
    defaultValues: { role: 'عنصر تنفيذي', target_status: 'نشط', longitude: 36.65, latitude: 36.15 },
  });

  const columns = useMemo<ColumnDef<TargetRecord>[]>(
    () => [
      { header: '#', accessorKey: 'person_id' },
      {
        header: 'الهدف / الرمز',
        cell: ({ row }) => (
          <Link
            to={`/targets/${row.original.person_id}`}
            className="font-bold text-sky-700 hover:underline dark:text-sky-400"
          >
            {row.original.full_name || row.original.code}
          </Link>
        ),
      },
      { header: 'الحالة', cell: ({ row }) => <StatusBadge status={row.original.target_status} /> },
      { header: 'الدور', accessorKey: 'role' },
      { header: 'الجنسية', cell: ({ row }) => row.original.nationality || '—' },
      { header: 'الخلية', cell: ({ row }) => row.original.affiliated_cell || '—' },
      {
        header: 'الروابط',
        cell: ({ row }) => (
          <Badge tone={row.original.actual_total_links >= 10 ? 'red' : row.original.actual_total_links > 0 ? 'amber' : 'neutral'}>
            {row.original.actual_total_links} ({row.original.actual_event_links}ح / {row.original.actual_track_links}م)
          </Badge>
        ),
      },
      {
        header: 'آخر نشاط',
        cell: ({ row }) => (
          <span className="font-mono text-xs" dir="ltr">
            {row.original.last_activity_date || '—'}
          </span>
        ),
      },
    ],
    [],
  );

  const table = useReactTable({
    data: data?.items ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const onSubmit = async (vals: TargetFormValues) => {
    try {
      await createMut.mutateAsync(vals);
      toast.success('تم إضافة الهدف بنجاح');
      setOpenAdd(false);
      reset();
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast.error(apiMsg || (err instanceof Error ? err.message : 'تعذر حفظ الهدف'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">الأهداف والمواقع</h1>
          <p className="text-xs text-slate-500">إجمالي النتائج: {data?.pagination.total ?? 0}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              data?.items &&
              exportToCsv(data.items as unknown as Record<string, unknown>[], 'targets_page.csv')
            }
          >
            <Download className="h-3.5 w-3.5" /> تصدير CSV
          </Button>
          <Button size="sm" onClick={() => setOpenAdd(true)}>
            <Plus className="h-3.5 w-3.5" /> إضافة هدف
          </Button>
        </div>
      </div>

      <Card className="flex flex-col gap-3 p-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full min-w-0 sm:min-w-[220px] sm:flex-1">
          <Search className="absolute start-3 top-3 h-4 w-4 text-slate-400 sm:top-2.5" />
          <Input
            className="ps-9"
            placeholder="بحث بالرمز، الاسم، الخلية، المنطقة..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          className="w-full sm:w-auto"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">كل الحالات</option>
          <option value="نشط">نشط</option>
          <option value="خامل">خامل</option>
          <option value="مفقود">مفقود</option>
          <option value="معتقل">معتقل</option>
          <option value="متوقف">متوقف</option>
        </Select>
      </Card>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : (
          <>
            {/* Mobile stacked cards (< 640px) */}
            <div className="divide-y divide-slate-200 sm:hidden dark:divide-slate-800">
              {(data?.items ?? []).length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-slate-500">
                  لا توجد أهداف مطابقة لخيارات البحث الحالية.
                  {(search || status !== 'all') ? (
                    <button
                      type="button"
                      onClick={() => { setSearch(''); setStatus('all'); setPage(1); }}
                      className="ms-2 font-bold text-amber-600 hover:underline cursor-pointer"
                    >
                      مسح الفلاتر
                    </button>
                  ) : null}
                </div>
              ) : (
                (data?.items ?? []).map((t) => (
                  <div key={t.person_id} className="space-y-2 p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/targets/${t.person_id}`}
                        className="min-w-0 break-words text-sm font-extrabold text-sky-700 hover:underline dark:text-sky-400"
                      >
                        #{t.person_id} · {t.full_name || t.code}
                      </Link>
                      <StatusBadge status={t.target_status} />
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <span>الدور: <strong>{t.role}</strong></span>
                      <span>الخلية: <strong>{t.affiliated_cell || '—'}</strong></span>
                      <span>الجنسية: <strong>{t.nationality || '—'}</strong></span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone={t.actual_total_links >= 10 ? 'red' : t.actual_total_links > 0 ? 'amber' : 'neutral'}>
                        {t.actual_total_links} ({t.actual_event_links}ح / {t.actual_track_links}م)
                      </Badge>
                      <span className="font-mono text-[11px] text-slate-500" dir="ltr">
                        {t.last_activity_date || '—'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Tablet/Desktop table (>= 640px) */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[680px] text-start text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((h) => (
                        <th key={h.id} className="whitespace-nowrap px-4 py-3 text-start font-bold">
                          {flexRender(h.column.columnDef.header, h.getContext())}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {table.getRowModel().rows.length === 0 ? (
                    <tr>
                      <td colSpan={columns.length} className="px-4 py-10 text-center text-xs text-slate-500">
                        لا توجد أهداف مطابقة لخيارات البحث الحالية.
                        {(search || status !== 'all') ? (
                          <button
                            type="button"
                            onClick={() => { setSearch(''); setStatus('all'); setPage(1); }}
                            className="ms-2 font-bold text-amber-600 hover:underline cursor-pointer"
                          >
                            مسح الفلاتر
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ) : (
                    table.getRowModel().rows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="px-4 py-2.5 text-xs">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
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
            <span>
              صفحة {data.pagination.page} من {data.pagination.totalPages}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                السابق
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                التالي
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <Dialog open={openAdd} onClose={() => setOpenAdd(false)} title="إضافة هدف جديد (يتطلب MongoDB)">
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold">معرّف الشخص</label>
            <Input type="number" {...register('person_id')} />
            {errors.person_id ? <p className="text-xs text-rose-600">{errors.person_id.message}</p> : null}
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">الرمز / الكنية</label>
            <Input {...register('code')} />
            {errors.code ? <p className="text-xs text-rose-600">{errors.code.message}</p> : null}
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">الحالة</label>
            <Select className="w-full" {...register('target_status')}>
              <option value="نشط">نشط</option>
              <option value="خامل">خامل</option>
              <option value="مفقود">مفقود</option>
              <option value="معتقل">معتقل</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">الخلية</label>
            <Input {...register('affiliated_cell')} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">خط الطول (lng)</label>
            <Input type="number" step="0.0001" dir="ltr" {...register('longitude')} />
            {errors.longitude ? <p className="text-xs text-rose-600">{errors.longitude.message}</p> : null}
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">خط العرض (lat)</label>
            <Input type="number" step="0.0001" dir="ltr" {...register('latitude')} />
            {errors.latitude ? <p className="text-xs text-rose-600">{errors.latitude.message}</p> : null}
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenAdd(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={createMut.isPending}>
              حفظ
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
