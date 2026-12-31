import { ExternalLink, FileText, Printer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAnalyticsSummary, useAtlasPdfMeta } from '@/features/gis/hooks/useGisData';
import { StaggerGrid, StaggerItem } from '@/components/ui/MotionWrappers';
import { Badge, Button, Card } from '@/components/ui/primitives';

export function ReportsPage() {
  const { data: pdfMeta } = useAtlasPdfMeta();
  const { data: summary } = useAnalyticsSummary();
  const directUrl = import.meta.env.VITE_ATLAS_PDF_URL || pdfMeta?.url || '';

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold">الأطلس والتقارير التنفيذية</h1>
        <p className="text-xs text-slate-500">
          إصدار ملف PDF للأطلس أو طباعة البطاقات والخريطة الحية مباشرة من المتصفح
        </p>
      </div>

      <StaggerGrid className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <StaggerItem>
          <Card className="h-full min-w-0 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-5">
          <div className="mb-3 flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
              <FileText className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h2 className="break-words font-extrabold">Syria_Idlib_GIS_Atlas.pdf</h2>
              <p className="text-xs text-slate-500">الأطلس الموحّد — 5 صفحات (A3 / A2)</p>
            </div>
          </div>
          <p className="mb-4 text-xs text-slate-600 dark:text-slate-300">
            {pdfMeta?.note || 'قم برفع ملف PDF إلى التخزين السحابي (Vercel Blob / Cloudinary) وتعيين ATLAS_PDF_URL.'}
          </p>
          {directUrl ? (
            <a href={directUrl} target="_blank" rel="noreferrer">
              <Button>
                <ExternalLink className="h-4 w-4" /> فتح وتحميل الأطلس PDF
              </Button>
            </a>
          ) : (
            <Badge tone="amber">بانتظار رابط التخزين السحابي (ATLAS_PDF_URL)</Badge>
          )}
        </Card>
        </StaggerItem>

        <StaggerItem>
        <Card className="h-full p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <div className="mb-3 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
              <Printer className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-extrabold">طباعة وتصدير حي</h2>
              <p className="text-xs text-slate-500">من أحدث بيانات الخريطة والقاعدة</p>
            </div>
          </div>
          <ul className="mb-4 space-y-1 text-xs text-slate-600 dark:text-slate-300">
            <li>• الأهداف: {summary?.totals.targets ?? '—'} (نشط: {summary?.totals.activeTargets ?? '—'})</li>
            <li>• الأحداث: {summary?.totals.events ?? '—'} | المسارات: {summary?.totals.tracks ?? '—'}</li>
            <li>• كل صفحة جدول تحتوي زر <strong>تصدير CSV</strong> فوري.</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> طباعة الصفحة الحالية
            </Button>
            <Link to="/map">
              <Button variant="outline">الانتقال للخريطة</Button>
            </Link>
          </div>
        </Card>
        </StaggerItem>
      </StaggerGrid>
    </div>
  );
}
