import { api } from '@/lib/api';
import type {
  AnalyzeTraceResponse,
  OverviewMetricsResponse,
  PaginatedTracesResponse,
  TraceDetailResponse,
  TraceFilterParams,
} from './traces.types';

export async function fetchOverviewMetrics(
  days = 14,
): Promise<OverviewMetricsResponse> {
  const { data } = await api.get<OverviewMetricsResponse>('/api/v1/overview/metrics', {
    params: { days },
  });
  return data;
}

export async function fetchTraces(
  params: TraceFilterParams = {},
): Promise<PaginatedTracesResponse> {
  const { data } = await api.get<PaginatedTracesResponse>('/api/v1/traces', {
    params,
  });
  return data;
}

export async function fetchTraceDetail(traceId: string): Promise<TraceDetailResponse> {
  const { data } = await api.get<TraceDetailResponse>(`/api/v1/traces/${traceId}`);
  return data;
}

export async function analyzeTraceWithAdvisor(
  traceId: string,
): Promise<AnalyzeTraceResponse> {
  const { data } = await api.post<AnalyzeTraceResponse>(
    `/api/v1/advisor/analyze/${traceId}`,
  );
  return data;
}
