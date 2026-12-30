import { apiClient } from '@/lib/axios';
import type { ApiResponse, PaginatedResult } from '@/types/api';
import type {
  AnalyticsSummary,
  CellSummary,
  EventRecord,
  MapGeoJsonPayload,
  QaIssueRecord,
  TargetDetailPayload,
  TargetRecord,
  TrackRecord,
} from '@/types/gis';

export async function fetchAnalyticsSummary() {
  const { data } = await apiClient.get<ApiResponse<AnalyticsSummary>>('/api/analytics/summary');
  if (!data.success) throw new Error(data.error);
  return data.data;
}

export async function fetchMapGeoJson(params?: Record<string, string | number | undefined>) {
  const { data } = await apiClient.get<ApiResponse<MapGeoJsonPayload>>('/api/map/geojson', {
    params,
  });
  if (!data.success) throw new Error(data.error);
  return data.data;
}

export async function fetchTargets(params: Record<string, string | number | undefined>) {
  const { data } = await apiClient.get<ApiResponse<PaginatedResult<TargetRecord>>>(
    '/api/targets',
    { params },
  );
  if (!data.success) throw new Error(data.error);
  return data.data;
}

export async function fetchTargetDetail(personId: number) {
  const { data } = await apiClient.get<ApiResponse<TargetDetailPayload>>(
    `/api/targets/${personId}`,
  );
  if (!data.success) throw new Error(data.error);
  return data.data;
}

export async function createTarget(payload: Partial<TargetRecord>) {
  const { data } = await apiClient.post<ApiResponse<TargetRecord>>('/api/targets', payload);
  if (!data.success) throw new Error(data.error);
  return data.data;
}

export async function fetchEvents(params: Record<string, string | number | undefined>) {
  const { data } = await apiClient.get<ApiResponse<PaginatedResult<EventRecord>>>('/api/events', {
    params,
  });
  if (!data.success) throw new Error(data.error);
  return data.data;
}

export async function createEvent(payload: Partial<EventRecord>) {
  const { data } = await apiClient.post<ApiResponse<EventRecord>>('/api/events', payload);
  if (!data.success) throw new Error(data.error);
  return data.data;
}

export async function fetchTracks(params: Record<string, string | number | undefined>) {
  const { data } = await apiClient.get<ApiResponse<PaginatedResult<TrackRecord>>>('/api/tracks', {
    params,
  });
  if (!data.success) throw new Error(data.error);
  return data.data;
}

export async function fetchCells() {
  const { data } = await apiClient.get<ApiResponse<{ items: CellSummary[] }>>('/api/cells');
  if (!data.success) throw new Error(data.error);
  return data.data.items;
}

export async function fetchQaIssues() {
  const { data } = await apiClient.get<ApiResponse<{ items: QaIssueRecord[]; total: number }>>(
    '/api/qa-issues',
  );
  if (!data.success) throw new Error(data.error);
  return data.data;
}

export async function fetchAtlasPdfMeta() {
  const { data } = await apiClient.get<
    ApiResponse<{ available: boolean; url: string | null; filename: string; pages: number; note: string }>
  >('/api/reports/atlas-pdf');
  if (!data.success) throw new Error(data.error);
  return data.data;
}
