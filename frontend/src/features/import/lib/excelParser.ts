import {
  detectEntityFromTable,
  mapRawGpkgRowToImport,
  type ImportEntity,
  type ParsedGeometry,
} from '@/features/import/lib/gpkgParser';

export interface ExcelSheetInfo {
  sheetName: string;
  rowCount: number;
  columns: string[];
  suggestedEntity: ImportEntity | null;
}

export interface OpenedExcel {
  sheets: ExcelSheetInfo[];
  extractRows: (sheetName: string, entity: ImportEntity) => Array<Record<string, unknown>>;
}

function cellToValue(val: unknown): unknown {
  if (val === null || val === undefined) return undefined;
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return undefined;
    // Use UTC calendar date to avoid timezone off-by-one shifts
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const d = String(val.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return val;
}

function tryParseInlineGeometry(val: unknown): ParsedGeometry {
  if (!val || typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as { type?: string; coordinates?: unknown };
    if (
      (parsed.type === 'Point' ||
        parsed.type === 'LineString' ||
        parsed.type === 'MultiLineString') &&
      Array.isArray(parsed.coordinates)
    ) {
      return parsed as ParsedGeometry;
    }
  } catch {
    return null;
  }
  return null;
}

export function convertSheetDataToRows(
  data: unknown[][],
  entity: ImportEntity,
): Array<Record<string, unknown>> {
  if (data.length < 2) return [];
  const headers = data[0].map((h) => String(h ?? '').trim());
  const rows: Array<Record<string, unknown>> = [];

  for (let i = 1; i < data.length; i++) {
    const cells = data[i];
    if (!Array.isArray(cells)) continue;
    const raw: Record<string, unknown> = {};
    let hasAnyValue = false;

    headers.forEach((header, colIdx) => {
      if (!header) return;
      const v = cellToValue(cells[colIdx]);
      if (v !== undefined && String(v).trim() !== '') {
        raw[header] = v;
        hasAnyValue = true;
      }
    });
    if (!hasAnyValue) continue;

    const inlineGeom = tryParseInlineGeometry(raw.geometry);
    if (inlineGeom) delete raw.geometry;
    rows.push(mapRawGpkgRowToImport(entity, raw, inlineGeom, rows.length + 1));
  }
  return rows;
}

/**
 * Reads all sheets of an Excel (.xlsx) workbook entirely inside the browser
 * using read-excel-file/browser (zero CVEs, zero server file uploads).
 */
export async function openExcelFile(file: File): Promise<OpenedExcel> {
  const readXlsxFile = (await import('read-excel-file/browser')).default;
  const rawSheets = await readXlsxFile(file);
  const sheetDataMap = new Map<string, unknown[][]>();
  const sheets: ExcelSheetInfo[] = [];

  for (const s of rawSheets) {
    const data = s.data as unknown[][];
    if (!data || data.length < 2) continue;
    const columns = data[0].map((h) => String(h ?? '').trim()).filter(Boolean);
    if (columns.length === 0) continue;

    // Count non-empty data rows
    let rowCount = 0;
    for (let i = 1; i < data.length; i++) {
      if (Array.isArray(data[i]) && data[i].some((c) => c !== null && c !== undefined && String(c).trim() !== '')) {
        rowCount += 1;
      }
    }
    if (rowCount === 0) continue;

    sheetDataMap.set(s.sheet, data);
    sheets.push({
      sheetName: s.sheet,
      rowCount,
      columns,
      suggestedEntity: detectEntityFromTable(s.sheet, columns),
    });
  }

  return {
    sheets,
    extractRows: (sheetName: string, entity: ImportEntity) => {
      const data = sheetDataMap.get(sheetName);
      if (!data) return [];
      return convertSheetDataToRows(data, entity);
    },
  };
}
