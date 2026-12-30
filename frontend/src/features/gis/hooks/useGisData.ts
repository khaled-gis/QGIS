import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createEvent,
  createTarget,
  fetchAnalyticsSummary,
  fetchAtlasPdfMeta,
  fetchCells,
  fetchEvents,
  fetchMapGeoJson,
  fetchQaIssues,
  fetchTargetDetail,
  fetchTargets,
  fetchTracks,
} from '@/features/gis/api/gisApi';

export function useAnalyticsSummary() {
  return useQuery({
    queryKey: ['analytics', 'summary'],
    queryFn: fetchAnalyticsSummary,
  });
}

export function useMapGeoJson(params?: Record<string, string | number | undefined>) {
  return useQuery({
    queryKey: ['map', 'geojson', params],
    queryFn: () => fetchMapGeoJson(params),
    staleTime: 2 * 60 * 1000,
  });
}

export function useTargets(params: Record<string, string | number | undefined>) {
  return useQuery({
    queryKey: ['targets', params],
    queryFn: () => fetchTargets(params),
    placeholderData: (prev) => prev,
  });
}

export function useTargetDetail(personId: number) {
  return useQuery({
    queryKey: ['target', personId],
    queryFn: () => fetchTargetDetail(personId),
    enabled: Number.isInteger(personId) && personId > 0,
  });
}

export function useCreateTarget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createTarget,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['targets'] });
      void qc.invalidateQueries({ queryKey: ['analytics'] });
      void qc.invalidateQueries({ queryKey: ['map'] });
    },
  });
}

export function useEvents(params: Record<string, string | number | undefined>) {
  return useQuery({
    queryKey: ['events', params],
    queryFn: () => fetchEvents(params),
    placeholderData: (prev) => prev,
  });
}

export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createEvent,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['events'] });
      void qc.invalidateQueries({ queryKey: ['analytics'] });
      void qc.invalidateQueries({ queryKey: ['map'] });
    },
  });
}

export function useTracks(params: Record<string, string | number | undefined>) {
  return useQuery({
    queryKey: ['tracks', params],
    queryFn: () => fetchTracks(params),
    placeholderData: (prev) => prev,
  });
}

export function useCells() {
  return useQuery({
    queryKey: ['cells'],
    queryFn: fetchCells,
  });
}

export function useQaIssues() {
  return useQuery({
    queryKey: ['qa-issues'],
    queryFn: fetchQaIssues,
  });
}

export function useAtlasPdfMeta() {
  return useQuery({
    queryKey: ['reports', 'atlas-pdf'],
    queryFn: fetchAtlasPdfMeta,
  });
}
