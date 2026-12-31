import { clsx, type ClassValue } from 'clsx';
import { format, parseISO, isValid } from 'date-fns';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateIso(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, 'yyyy-MM-dd');
}

export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '0';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function buildTargetMapLabel(code: string, lastDate?: string | null): string {
  return lastDate ? `موقع: ${code} · ${lastDate}` : `موقع: ${code}`;
}

export function buildEventMapLabel(eventLabel: string, eventDate?: string | null): string {
  return eventDate ? `حدث: ${eventLabel} · ${eventDate}` : `حدث: ${eventLabel}`;
}

export function buildTrackMapLabel(
  trackId: number,
  driverName: string | null | undefined,
  lengthKm: number,
  trackDate?: string | null,
): string {
  const base = `مسار #${trackId}: ${driverName || 'غير محدد'} (${Math.round(lengthKm)} كم)`;
  return trackDate ? `${base} · ${trackDate}` : base;
}

export function exportToCsv<T extends Record<string, unknown>>(
  rows: T[],
  filename: string,
  headers?: Array<{ key: keyof T; label: string }>,
) {
  if (rows.length === 0) return;
  const cols =
    headers ?? Object.keys(rows[0]).map((key) => ({ key: key as keyof T, label: key }));
  const escape = (val: unknown) => {
    const raw = val === null || val === undefined ? '' : String(val);
    // Guard against CSV formula injection (CWE-1236) while keeping plain negative numbers intact
    const isFormulaRisk =
      /^[=+\-@\t\r]/.test(raw) && !(typeof val === 'number' || /^-\d+(\.\d+)?$/.test(raw));
    const safe = isFormulaRisk ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = [
    cols.map((c) => escape(c.label)).join(','),
    ...rows.map((r) => cols.map((c) => escape(r[c.key])).join(',')),
  ].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
