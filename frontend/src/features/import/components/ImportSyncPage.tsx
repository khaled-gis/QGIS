import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Layers,
  Loader2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  openExcelFile,
  type ExcelSheetInfo,
  type OpenedExcel,
} from '@/features/import/lib/excelParser';
import {
  openGpkgFile,
  type GpkgLayerInfo,
  type ImportEntity,
  type OpenedGpkg,
} from '@/features/import/lib/gpkgParser';
import { apiClient } from '@/lib/axios';
import { StaggerGrid, StaggerItem } from '@/components/ui/MotionWrappers';
import { Badge, Button, Card, Select } from '@/components/ui/primitives';
import type { ApiResponse } from '@/types/api';

interface PreviewResult {
  mode: 'preview' | 'committed';
  dataSource?: string;
  entity: ImportEntity;
  received: number;
  validCount: number;
  invalidCount: number;
  upserted?: number;
  batches?: number;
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

const MAX_TEXT_BYTES = 5 * 1024 * 1024; // 5 MB for CSV/JSON
const MAX_EXCEL_BYTES = 15 * 1024 * 1024; // 15 MB client-side XLSX
const MAX_GPKG_BYTES = 50 * 1024 * 1024; // 50 MB client-side WASM SQLite
const BATCH_SIZE = 200; // Keeps each API POST comfortably under Vercel's 4.5 MB body limit

export function ImportSyncPage() {
  const qc = useQueryClient();
  const gpkgRef = useRef<OpenedGpkg | null>(null);
  const excelRef = useRef<OpenedExcel | null>(null);

  const [entity, setEntity] = useState<ImportEntity>('events');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [fileName, setFileName] = useState('');
  const [gpkgLayers, setGpkgLayers] = useState<GpkgLayerInfo[]>([]);
  const [selectedLayer, setSelectedLayer] = useState('');
  const [excelSheets, setExcelSheets] = useState<ExcelSheetInfo[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [parsing, setParsing] = useState(false);
  const [progress, setProgress] = useState('');
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      gpkgRef.current?.close();
      gpkgRef.current = null;
      excelRef.current = null;
    };
  }, []);

  const extractGpkgLayer = (layerName: string, targetEntity: ImportEntity) => {
    const opened = gpkgRef.current;
    if (!opened) return;
    const extracted = opened.extractRows(layerName, targetEntity);
    setRows(extracted);
    setPreview(null);
    toast.success(`تم استخراج ${extracted.length} سجل من الطبقة «${layerName}»`);
  };

  const extractExcelSheet = (sheetName: string, targetEntity: ImportEntity) => {
    const opened = excelRef.current;
    if (!opened) return;
    const extracted = opened.extractRows(sheetName, targetEntity);
    setRows(extracted);
    setPreview(null);
    toast.success(`تم استخراج ${extracted.length} سجل من ورقة «${sheetName}»`);
  };

  const handleFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    const isGpkg = lower.endsWith('.gpkg');
    const isXlsx = lower.endsWith('.xlsx');
    const isOldXls = lower.endsWith('.xls');

    if (isOldXls) {
      toast.error('صيغة .xls القديمة غير مدعومة لأسباب أمنية — افتح الملف في Excel واحفظه بصيغة .xlsx');
      return;
    }

    const maxBytes = isGpkg ? MAX_GPKG_BYTES : isXlsx ? MAX_EXCEL_BYTES : MAX_TEXT_BYTES;
    if (file.size > maxBytes) {
      toast.error(
        isGpkg
          ? 'حجم ملف GeoPackage يتجاوز الحد الأقصى (50 ميجابايت)'
          : isXlsx
            ? 'حجم ملف Excel يتجاوز الحد الأقصى (15 ميجابايت)'
            : 'حجم الملف يتجاوز الحد المسموح به (5 ميجابايت)',
      );
      return;
    }

    gpkgRef.current?.close();
    gpkgRef.current = null;
    excelRef.current = null;
    setGpkgLayers([]);
    setSelectedLayer('');
    setExcelSheets([]);
    setSelectedSheet('');
    setRows([]);
    setFileName(file.name);
    setPreview(null);
    setParsing(true);

    try {
      if (isGpkg) {
        const opened = await openGpkgFile(file);
        gpkgRef.current = opened;
        setGpkgLayers(opened.layers);

        const defaultLayer =
          opened.layers.find((l) => l.suggestedEntity === entity) ||
          opened.layers.find((l) => l.suggestedEntity !== null) ||
          opened.layers[0];

        if (!defaultLayer) {
          toast.error('لم يُعثر على جداول بيانات داخل ملف GeoPackage');
          return;
        }
        const nextEntity = defaultLayer.suggestedEntity ?? entity;
        setSelectedLayer(defaultLayer.tableName);
        setEntity(nextEntity);
        const extracted = opened.extractRows(defaultLayer.tableName, nextEntity);
        setRows(extracted);
        toast.success(
          `فُتح ملف ${file.name} محلياً في المتصفح (${opened.layers.length} طبقة، استُخرج ${extracted.length} سجل من «${defaultLayer.tableName}»)`,
        );
        return;
      }

      if (isXlsx) {
        const opened = await openExcelFile(file);
        excelRef.current = opened;
        setExcelSheets(opened.sheets);

        const defaultSheet =
          opened.sheets.find((s) => s.suggestedEntity === entity) ||
          opened.sheets.find((s) => s.suggestedEntity !== null) ||
          opened.sheets[0];

        if (!defaultSheet) {
          toast.error('لم يُعثر على أوراق بيانات غير فارغة داخل ملف Excel');
          return;
        }
        const nextEntity = defaultSheet.suggestedEntity ?? entity;
        setSelectedSheet(defaultSheet.sheetName);
        setEntity(nextEntity);
        const extracted = opened.extractRows(defaultSheet.sheetName, nextEntity);
        setRows(extracted);
        toast.success(
          `فُتح ملف Excel ${file.name} محلياً (${opened.sheets.length} ورقة، استُخرج ${extracted.length} سجل من «${defaultSheet.sheetName}»)`,
        );
        return;
      }

      const text = await file.text();
      let parsed: Array<Record<string, unknown>> = [];
      if (lower.endsWith('.json') || lower.endsWith('.geojson')) {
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
      toast.error(
        isGpkg
          ? 'تعذر فتح ملف GeoPackage — تأكد أنه ملف SQLite/GPKG صالح غير تالف'
          : isXlsx
            ? 'تعذر قراءة ملف Excel — تأكد أنه ملف .xlsx صالح وغير محمي بكلمة مرور'
            : 'تعذر قراءة الملف — تأكد أنه JSON أو GeoJSON أو CSV صالح',
      );
    } finally {
      setParsing(false);
    }
  };

  const runImport = async (dryRun: boolean) => {
    if (rows.length === 0) {
      toast.error('ارفع ملفاً أولاً');
      return;
    }
    setBusy(true);
    setProgress('');

    try {
      const totalBatches = Math.ceil(rows.length / BATCH_SIZE);
      let totalReceived = 0;
      let totalValid = 0;
      let totalInvalid = 0;
      let totalUpserted = 0;
      let dataSource: string | undefined;
      const allInvalid: Array<{ index: number; errors: Record<string, string[] | undefined> }> = [];

      for (let b = 0; b < totalBatches; b++) {
        const start = b * BATCH_SIZE;
        const slice = rows.slice(start, start + BATCH_SIZE);
        setProgress(`دفعة ${b + 1} من ${totalBatches} (${slice.length} سجل)...`);

        const { data } = await apiClient.post<ApiResponse<PreviewResult>>('/api/import', {
          entity,
          dryRun,
          rows: slice,
        });
        if (!data.success) throw new Error(data.error);

        dataSource = data.data.dataSource;
        totalReceived += data.data.received;
        totalValid += data.data.validCount;
        totalInvalid += data.data.invalidCount;
        totalUpserted += data.data.upserted ?? 0;
        if (data.data.invalidRows?.length) {
          for (const inv of data.data.invalidRows) {
            allInvalid.push({ index: start + inv.index, errors: inv.errors });
          }
        }
      }

      const agg: PreviewResult = {
        mode: dryRun ? 'preview' : 'committed',
        dataSource,
        entity,
        received: totalReceived,
        validCount: totalValid,
        invalidCount: totalInvalid,
        upserted: dryRun ? undefined : totalUpserted,
        batches: totalBatches,
        invalidRows: allInvalid.slice(0, 25),
      };
      setPreview(agg);

      if (!dryRun) {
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
          ? `فحص جاهز: ${totalValid} سجل صالح / ${totalInvalid} غير صالح`
          : `تمت إضافة/تحديث ${totalUpserted} سجل في MongoDB!`,
      );
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        (err instanceof Error ? err.message : 'فشلت العملية');
      toast.error(msg);
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  const activeLayerInfo = gpkgLayers.find((l) => l.tableName === selectedLayer);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold sm:text-2xl">استيراد ومزامنة الجداول المباشرة</h1>
        <p className="break-words text-xs text-slate-500 sm:text-sm">
          ارفع ملفات <code>.gpkg</code> من QGIS أو <strong>Excel (<code>.xlsx</code>)</strong> أو <code>CSV</code> / <code>JSON</code> / <code>GeoJSON</code> — تُقرأ محلياً داخل متصفحك ثم تُدمج مع البيانات القديمة (Upsert) دون حذف أي سجل سابق.
        </p>
      </div>

      {/* 3 Sync Options Overview */}
      <StaggerGrid className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StaggerItem>
          <Card className="h-full border-amber-300 bg-amber-50/60 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-amber-500/30 dark:bg-amber-500/10">
            <div className="mb-1 flex items-center gap-2 font-extrabold text-amber-900 dark:text-amber-300">
              <Layers className="h-4 w-4" /> ملفات GeoPackage (.gpkg) مباشرة!
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              يدعم حتى <strong>50 ميجابايت</strong> محلياً عبر WebAssembly، مع تحويل تلقائي لإحداثيات <code>EPSG:3395</code> و<code>EPSG:3857</code> إلى <code>WGS 84</code> وتطبيع التواريخ العربية.
            </p>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card className="h-full p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="mb-1 flex items-center gap-2 font-extrabold">
              <FileSpreadsheet className="h-4 w-4 text-sky-600" /> Excel (.xlsx) و CSV / GeoJSON
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              يدعم أوراق Excel المتعددة (<code>.xlsx</code> حتى 15 ميجابايت)، وتواريخ Excel التلقائية، وتطبيع الأرقام العربية وأسماء الأعمدة.
            </p>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card className="h-full p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="mb-1 flex items-center gap-2 font-extrabold">
              <Database className="h-4 w-4 text-violet-600" /> تقسيم دفعات تلقائي
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              تُرسل الملفات الكبيرة تلقائياً على دفعات (<code>{BATCH_SIZE}</code> سجل/دفعة) لتجاوز حد رفع Vercel وتحديث الخريطة فوراً.
            </p>
          </Card>
        </StaggerItem>
      </StaggerGrid>

      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Select
            className="w-full sm:w-auto"
            value={entity}
            onChange={(e) => {
              const next = e.target.value as ImportEntity;
              setEntity(next);
              setPreview(null);
              if (gpkgRef.current && selectedLayer) {
                extractGpkgLayer(selectedLayer, next);
              } else if (excelRef.current && selectedSheet) {
                extractExcelSheet(selectedSheet, next);
              }
            }}
          >
            <option value="events">الأحداث واللقاءات (events)</option>
            <option value="targets">الأهداف والمواقع (targets)</option>
            <option value="tracks">المسارات (tracks)</option>
          </Select>

          <label className="inline-flex min-h-11 max-w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold hover:border-amber-500 sm:min-h-0 dark:border-slate-700 dark:bg-slate-800/50">
            {parsing ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-500" />
            ) : (
              <Upload className="h-4 w-4 shrink-0 text-amber-500" />
            )}
            <span className="truncate">
              {fileName || 'اختر ملف GPKG أو Excel (.xlsx) أو CSV أو GeoJSON'}
            </span>
            <input
              type="file"
              accept=".gpkg,.xlsx,.xls,.csv,.json,.geojson"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
              }}
            />
          </label>

          {rows.length > 0 ? <Badge tone="blue">{rows.length} صف جاهز</Badge> : null}
        </div>

        {/* GeoPackage Layer Picker */}
        {gpkgLayers.length > 0 ? (
          <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 text-xs dark:border-amber-500/30 dark:bg-amber-500/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-extrabold text-amber-900 dark:text-amber-300">
                <Layers className="h-4 w-4" /> الطبقات المكتشفة داخل ملف GeoPackage ({gpkgLayers.length})
              </div>
              {activeLayerInfo?.srsId ? (
                <Badge tone={activeLayerInfo.srsId === 4326 ? 'green' : 'amber'} dir="ltr">
                  EPSG:{activeLayerInfo.srsId}
                  {activeLayerInfo.srsId !== 4326 ? ' → 4326 تلقائياً' : ''}
                </Badge>
              ) : null}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {gpkgLayers.map((layer) => {
                const active = layer.tableName === selectedLayer;
                return (
                  <button
                    key={layer.tableName}
                    type="button"
                    onClick={() => {
                      const nextEntity = layer.suggestedEntity ?? entity;
                      setSelectedLayer(layer.tableName);
                      setEntity(nextEntity);
                      extractGpkgLayer(layer.tableName, nextEntity);
                    }}
                    className={`rounded-lg border p-2.5 text-start transition-all cursor-pointer ${
                      active
                        ? 'border-amber-500 bg-white shadow-sm ring-1 ring-amber-400 dark:bg-slate-900'
                        : 'border-slate-200 bg-white/70 hover:border-amber-300 dark:border-slate-700 dark:bg-slate-900/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-extrabold">{layer.tableName}</span>
                      <Badge tone="neutral">{layer.rowCount}</Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[10.5px] text-slate-500">
                      <span>{layer.geometryType || 'جدول وصفي'}</span>
                      {layer.srsId ? <span dir="ltr">· EPSG:{layer.srsId}</span> : null}
                      {layer.suggestedEntity ? (
                        <span className="font-bold text-amber-700 dark:text-amber-400">
                          · {layer.suggestedEntity}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Excel Multi-Sheet Picker */}
        {excelSheets.length > 0 ? (
          <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <div className="flex items-center gap-1.5 font-extrabold text-emerald-900 dark:text-emerald-300">
              <FileSpreadsheet className="h-4 w-4" /> أوراق العمل المكتشفة داخل ملف Excel ({excelSheets.length})
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {excelSheets.map((sheet) => {
                const active = sheet.sheetName === selectedSheet;
                return (
                  <button
                    key={sheet.sheetName}
                    type="button"
                    onClick={() => {
                      const nextEntity = sheet.suggestedEntity ?? entity;
                      setSelectedSheet(sheet.sheetName);
                      setEntity(nextEntity);
                      extractExcelSheet(sheet.sheetName, nextEntity);
                    }}
                    className={`rounded-lg border p-2.5 text-start transition-all cursor-pointer ${
                      active
                        ? 'border-emerald-500 bg-white shadow-sm ring-1 ring-emerald-400 dark:bg-slate-900'
                        : 'border-slate-200 bg-white/70 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-900/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-extrabold">{sheet.sheetName}</span>
                      <Badge tone="neutral">{sheet.rowCount}</Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[10.5px] text-slate-500">
                      <span>{sheet.columns.length} عمود</span>
                      {sheet.suggestedEntity ? (
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">
                          · {sheet.suggestedEntity}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" disabled={busy || parsing || rows.length === 0} onClick={() => runImport(true)}>
            <CheckCircle2 className="h-4 w-4" /> فحص ومعاينة قبل الحفظ (Dry Run)
          </Button>
          <Button disabled={busy || parsing || rows.length === 0} onClick={() => runImport(false)}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
            دمج وإضافة إلى المنصة (MongoDB)
          </Button>
          {progress ? <span className="text-xs font-bold text-amber-600">{progress}</span> : null}
        </div>

        {preview ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-700 dark:bg-slate-800/40">
            <div className="mb-2 flex flex-wrap gap-2">
              <Badge tone="green">صالح: {preview.validCount}</Badge>
              <Badge tone={preview.invalidCount > 0 ? 'red' : 'neutral'}>غير صالح: {preview.invalidCount}</Badge>
              {preview.upserted !== undefined ? (
                <Badge tone="blue">تم حفظ/تحديث: {preview.upserted}</Badge>
              ) : null}
              {preview.batches && preview.batches > 1 ? (
                <Badge tone="neutral">دفعات: {preview.batches}</Badge>
              ) : null}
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
