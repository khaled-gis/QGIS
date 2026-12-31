import { AlertTriangle, Download } from 'lucide-react';
import { useQaIssues } from '@/features/gis/hooks/useGisData';
import { Badge, Button, Card, Skeleton } from '@/components/ui/primitives';
import { exportToCsv } from '@/lib/utils';

export function QaIssuesPage() {
  const { data, isLoading } = useQaIssues();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            سجل مراجعة جودة البيانات (QA)
          </h1>
          <p className="text-xs text-slate-500">
            بنود موسومة للمراجعة اليدوية دون تخمين أو حذف: {data?.total ?? 0}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            data?.items &&
            exportToCsv(data.items as unknown as Record<string, unknown>[], 'qa_issues.csv')
          }
        >
          <Download className="h-3.5 w-3.5" /> تصدير CSV
        </Button>
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : (
          <>
            {/* Mobile stacked cards (< 640px) */}
            <div className="divide-y divide-slate-200 sm:hidden dark:divide-slate-800">
              {(data?.items ?? []).map((item, i) => (
                <div key={`${item.table_name}-${item.record_id}-${i}`} className="space-y-1.5 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone="neutral">{item.table_name}</Badge>
                    <span className="font-mono text-[11px] text-slate-500">#{item.record_id}</span>
                  </div>
                  <div className="break-words font-bold">{item.label}</div>
                  <div className="break-words text-amber-800 dark:text-amber-300">{item.qa_flag}</div>
                </div>
              ))}
            </div>

            {/* Tablet/Desktop table (>= 640px) */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[560px] text-start text-xs">
                <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3 text-start">الجدول</th>
                    <th className="whitespace-nowrap px-4 py-3 text-start">المعرّف</th>
                    <th className="px-4 py-3 text-start">العنصر</th>
                    <th className="px-4 py-3 text-start">تفاصيل التنبيه</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(data?.items ?? []).map((item, i) => (
                    <tr key={`${item.table_name}-${item.record_id}-${i}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="whitespace-nowrap px-4 py-2.5"><Badge tone="neutral">{item.table_name}</Badge></td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono">{item.record_id}</td>
                      <td className="break-words px-4 py-2.5 font-bold">{item.label}</td>
                      <td className="break-words px-4 py-2.5 text-amber-800 dark:text-amber-300">{item.qa_flag}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
