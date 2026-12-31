import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Database, FileSpreadsheet, Upload, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient } from '@/lib/axios';
import { StaggerGrid, StaggerItem } from '@/components/ui/MotionWrappers';
import { Badge, Button, Card, Select } from '@/components/ui/primitives';
import type { ApiResponse } from '@/types/api';

type EntityType = 'events' | 'targets' | 'tracks';

interface PreviewResult {
  mode: 'preview' | 'committed';
  dataSource?: string;
  entity: EntityType;
  received: number;
  validCount: number;
  invalidCount: number;
  upserted?: number;
  invalidRows?: Array<{ index: number; errors: Record<string, string[] | undefined> }>;
  sampleValid?: Array<Record<string, unknown>>;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseCsvSimple(text: string): Array<Record<string, string>> {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = vals[i] ?? '';
    });
    return row;
  });
}

function normalizeRow(row: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(row)) {
    const k = key.trim();
    if (!k) continue;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed !== '') clean[k] = trimmed;
    } else if (val !== undefined) {
      clean[k] = val;
    }
  }
  return clean;
}

const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB

export function ImportSyncPage() {
  const qc = useQueryClient();
  const [entity, setEntity] = useState<EntityType>('events');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (file: File) => {
    if (file.size > MAX_IMPORT_BYTES) {
      toast.error('حجم الملف يتجاوز الحد المسموح به (5 ميجابايت)');
      return;
    }
    setFileName(file.name);
    setPreview(null);
    const text = await file.text();
    try {
      let parsed: Array<Record<string, unknown>> = [];
      if (file.name.toLowerCase().endsWith('.json') || file.name.toLowerCase().endsWith('.geojson')) {
        const j = JSON.parse(text);
        if (Array.isArray(j)) {
          parsed = j.map((r) => normalizeRow(r as Record<string, unknown>));
        } else if (Array.isArray(j.features)) {
          parsed = j.features.map((f: { properties?: Record<string, unknown>; geometry?: unknown }) =>
            normalizeRow({
              ...(f.properties || {}),
              geometry: f.geometry,
            }),
          );
        }
      } else {
        parsed = parseCsvSimple(text).map(normalizeRow);
      }
      setRows(parsed);
      toast.success(`تم قراءة ${parsed.length} صف من ${file.name}`);
    } catch {
      toast.error('تعذر قراءة الملف — تأكد أنه JSON أو GeoJSON أو CSV صالح');
    }
  };

  const runImport = async (dryRun: boolean) => {
    if (rows.length === 0) {
      toast.error('ارفع ملفاً أولاً');
      return;
    }
    setBusy(true);
    try {
      const { data } = await apiClient.post<ApiResponse<PreviewResult>>('/api/import', {
        entity,
        dryRun,
        rows,
      });
      if (!data.success) throw new Error(data.error);
      setPreview(data.data);
      if (!dryRun) {
        // Refresh cached map, tables, and analytics immediately after live commit
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['map'] }),
          qc.invalidateQueries({ queryKey: ['analytics'] }),
          qc.invalidateQueries({ queryKey: ['targets'] }),
          qc.invalidateQueries({ queryKey: ['events'] }),
          qc.invalidateQueries({ queryKey: ['tracks'] }),
          qc.invalidateQueries({ queryKey: ['cells'] }),
          qc.invalidateQueries({ queryKey: ['qa-issues'] }),
        ]);
      }
      toast.success(
        dryRun
          ? `فحص جاهز: ${data.data.validCount} سجل صالح / ${data.data.invalidCount} غير صالح`
          : `تمت إضافة/تحديث ${data.data.upserted ?? 0} سجل في MongoDB!`,
      );
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        (err instanceof Error ? err.message : 'فشلت العملية');
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold sm:text-2xl">استيراد ومزامنة الجداول المباشرة</h1>
        <p className="break-words text-xs text-slate-500 sm:text-sm">
          أضف أحداثك أو مساراتك أو أهدافك الجديدة عبر ملف <code>CSV</code> أو <code>JSON</code> أو <code>GeoJSON</code> — ستُدمج مع القديمة (Upsert) دون حذف أي سجل سابق.
        </p>
      </div>

      {/* 3 Sync Options Overview */}
      <StaggerGrid className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StaggerItem>
          <Card className="h-full border-amber-300 bg-amber-50/60 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-amber-500/30 dark:bg-amber-500/10">
            <div className="mb-1 flex items-center gap-2 font-extrabold text-amber-900 dark:text-amber-300">
              <FileSpreadsheet className="h-4 w-4" /> الطريقة 1 (جاهزة الآن)
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              ارفع ملف CSV / GeoJSON من Excel أو QGIS هنا؛ يتم فحصه بـ Zod ودمجه مباشرة مع السجلات القديمة.
            </p>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card className="h-full p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="mb-1 flex items-center gap-2 font-extrabold">
              <Database className="h-4 w-4 text-sky-600" /> الطريقة 2 (Google Sheets Sync)
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              عدّل على Google Sheets فتُرسل البيانات تلقائياً عبر Webhook إلى <code>POST /api/import</code> كلما أضفت صفاً جديداً.
            </p>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card className="h-full p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="mb-1 flex items-center gap-2 font-extrabold">
              <Upload className="h-4 w-4 text-violet-600" /> الطريقة 3 (QGIS مباشر)
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              زر Python خفيف داخل QGIS يصدّر التعديلات الجديدة ويرسلها مباشرة إلى المنصة في ثوانٍ.
            </p>
          </Card>
        </StaggerItem>
      </StaggerGrid>

      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Select className="w-full sm:w-auto" value={entity} onChange={(e) => { setEntity(e.target.value as EntityType); setPreview(null); }}>
            <option value="events">الأحداث واللقاءات (events)</option>
            <option value="targets">الأهداف والمواقع (targets)</option>
            <option value="tracks">المسارات (tracks)</option>
          </Select>

          <label className="inline-flex min-h-11 max-w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold hover:border-amber-500 sm:min-h-0 dark:border-slate-700 dark:bg-slate-800/50">
            <Upload className="h-4 w-4 shrink-0 text-amber-500" />
            <span className="truncate">{fileName || 'اختر ملف CSV أو JSON أو GeoJSON'}</span>
            <input
              type="file"
              accept=".csv,.json,.geojson"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
              }}
            />
          </label>

          {rows.length > 0 ? <Badge tone="blue">{rows.length} صف محمّل</Badge> : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy || rows.length === 0} onClick={() => runImport(true)}>
            <CheckCircle2 className="h-4 w-4" /> فحص ومعاينة قبل الحفظ (Dry Run)
          </Button>
          <Button disabled={busy || rows.length === 0} onClick={() => runImport(false)}>
            <Database className="h-4 w-4" /> دمج وإضافة إلى المنصة (MongoDB)
          </Button>
        </div>

        {preview ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-700 dark:bg-slate-800/40">
            <div className="mb-2 flex flex-wrap gap-2">
              <Badge tone="green">صالح: {preview.validCount}</Badge>
              <Badge tone={preview.invalidCount > 0 ? 'red' : 'neutral'}>غير صالح: {preview.invalidCount}</Badge>
              {preview.dataSource ? <Badge tone="amber">المصدر: {preview.dataSource}</Badge> : null}
            </div>
            {preview.invalidRows && preview.invalidRows.length > 0 ? (
              <div className="mt-2 space-y-1 text-rose-700 dark:text-rose-300">
                <div className="flex items-center gap-1 font-bold">
                  <AlertTriangle className="h-3.5 w-3.5" /> صفوف تحتاج تصحيحاً:
                </div>
                {preview.invalidRows.slice(0, 6).map((r) => (
                  <div key={r.index} className="break-all font-mono text-[11px]">
                    صف #{r.index}: {JSON.stringify(r.errors)}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-emerald-700 dark:text-emerald-400">كل الصفوف اجتازت التحقق بنجاح!</p>
            )}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
