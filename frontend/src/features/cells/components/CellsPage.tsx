import { useCells } from '@/features/gis/hooks/useGisData';
import { StaggerGrid, StaggerItem } from '@/components/ui/MotionWrappers';
import { Badge, Card, Skeleton } from '@/components/ui/primitives';

export function CellsPage() {
  const { data, isLoading } = useCells();

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36" />)}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold">الخلايا والنطاقات التقديرية</h1>
        <p className="text-xs text-slate-500">تحليل مجمّع للأعضاء والنشطين وإجمالي الروابط لكل خلية</p>
      </div>
      <StaggerGrid className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {(data ?? []).map((cell) => (
          <StaggerItem key={cell.affiliated_cell}>
            <Card className="h-full min-w-0 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 break-words font-extrabold">{cell.affiliated_cell}</h3>
                <Badge tone={cell.total_links >= 20 ? 'red' : cell.total_links > 0 ? 'amber' : 'neutral'}>
                  {cell.total_links} رابط
                </Badge>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                  <div className="text-base font-extrabold">{cell.member_count}</div>
                  <div className="text-[10px] text-slate-500">عضو</div>
                </div>
                <div className="rounded-lg bg-rose-50 p-2 dark:bg-rose-500/10">
                  <div className="text-base font-extrabold text-rose-700 dark:text-rose-400">{cell.active_count}</div>
                  <div className="text-[10px] text-slate-500">نشط</div>
                </div>
                <div className="rounded-lg bg-sky-50 p-2 dark:bg-sky-500/10">
                  <div className="text-base font-extrabold text-sky-700 dark:text-sky-400">{cell.area_km2 ?? '—'}</div>
                  <div className="text-[10px] text-slate-500">كم²</div>
                </div>
              </div>
            </Card>
          </StaggerItem>
        ))}
      </StaggerGrid>
    </div>
  );
}
