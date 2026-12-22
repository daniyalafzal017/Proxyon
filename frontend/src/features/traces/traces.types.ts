export type TraceVerdict = 'allow' | 'block' | 'redacted' | 'hitl_pending';
export type AdvisorSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface TraceToolCall {
  id?: string;
  name: string;
  arguments: unknown;
  result?: unknown;
}

export interface TriggeredRule {
  rule: string;
  category: string;
  severity: AdvisorSeverity;
  detail?: string;
}

export interface RecommendedApproach {
  title: string;
  description: string;
  tradeOffs?: string;
}

export interface AdvisorReport {
  id: string;
  traceId: string;
  issueSummary: string;
  rootCause: string;
  severity: AdvisorSeverity;
  recommendedApproaches: RecommendedApproach[];
  codeFix: string;
  estimatedSavings: string | null;
  createdAt: string;
}

export interface TraceRecord {
  id: string;
  workspaceId: string;
  sessionId: string | null;
  model: string;
  rawInput: Record<string, unknown>;
  sanitizedInput: Record<string, unknown>;
  output: Record<string, unknown> | null;
  toolCalls: TraceToolCall[];
  promptTokens: number;
  completionTokens: number;
  costUsd: string;
  latencyMs: number;
  riskScore: string;
  verdict: TraceVerdict;
  triggeredRules: TriggeredRule[];
  createdAt: string;
  advisorReports?: AdvisorReport[];
}

export interface PaginatedTracesResponse {
  data: TraceRecord[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}

export interface TraceDetailResponse {
  trace: TraceRecord & {
    advisorReports: AdvisorReport[];
  };
}

export interface DailyMetricPoint {
  date: string;
  requests: number;
  blocked: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
}

export interface OverviewMetricsResponse {
  windowDays: number;
  kpis: {
    totalRequests: number;
    blockedRequests: number;
    redactedRequests: number;
    hitlPendingRequests: number;
    blockRatePercent: number;
    totalPromptTokens: number;
    totalCompletionTokens: number;
    totalTokens: number;
    totalCostUsd: number;
    avgLatencyMs: number;
    avgRiskScore: number;
  };
  dailyTrend: DailyMetricPoint[];
  riskBreakdown: {
    byVerdict: Record<TraceVerdict, number>;
    byRiskTier: {
      low: number;
      medium: number;
      high: number;
      critical: number;
    };
    topTriggeredRules: Array<{
      rule: string;
      category: string;
      count: number;
    }>;
  };
}

export interface SimulatorRunResponse {
  workspaceId: string;
  insertedCount: number;
  summary: {
    total: number;
    allow: number;
    block: number;
    redacted: number;
    hitlPending: number;
    totalTokens: number;
    totalCostUsd: number;
  };
}

export interface AnalyzeTraceResponse {
  report: AdvisorReport;
  cached: boolean;
  source: 'cache' | 'neon_ai_gateway' | 'openai' | 'gemini' | 'rule_based';
}

export interface TraceFilterParams {
  verdict?: TraceVerdict;
  model?: string;
  minRisk?: number;
  search?: string;
  limit?: number;
  offset?: number;
}
