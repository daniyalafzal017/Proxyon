import { and, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../config/db';
import {
  traces,
  workspaces,
  type AdvisorReport,
  type Trace,
  type TraceVerdict,
} from '../../db/schema';
import { AppError } from '../../shared/errors/app-error';
import type { ListTracesQuery, OverviewMetricsQuery } from './traces.schema';

export interface PaginatedTracesResponse {
  data: Trace[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}

export interface TraceDetailResponse {
  trace: Trace & {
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

async function resolveOwnedWorkspaceIds(
  userId: string,
  requestedWorkspaceId?: string,
): Promise<string[]> {
  const userWorkspaces = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.userId, userId));

  const ownedIds = userWorkspaces.map((row) => row.id);

  if (requestedWorkspaceId) {
    if (!ownedIds.includes(requestedWorkspaceId)) {
      throw AppError.notFound('Workspace not found for authenticated user');
    }
    return [requestedWorkspaceId];
  }

  return ownedIds;
}

export async function listTraces(
  userId: string,
  query: ListTracesQuery,
): Promise<PaginatedTracesResponse> {
  const workspaceIds = await resolveOwnedWorkspaceIds(userId, query.workspaceId);

  if (workspaceIds.length === 0) {
    return {
      data: [],
      pagination: {
        total: 0,
        limit: query.limit,
        offset: query.offset,
        hasMore: false,
      },
    };
  }

  const conditions: SQL[] = [inArray(traces.workspaceId, workspaceIds)];

  if (query.verdict) {
    conditions.push(eq(traces.verdict, query.verdict));
  }
  if (query.model) {
    conditions.push(eq(traces.model, query.model));
  }
  if (query.sessionId) {
    conditions.push(eq(traces.sessionId, query.sessionId));
  }
  if (query.minRisk !== undefined) {
    conditions.push(gte(traces.riskScore, query.minRisk.toFixed(2)));
  }
  if (query.maxRisk !== undefined) {
    conditions.push(lte(traces.riskScore, query.maxRisk.toFixed(2)));
  }
  if (query.from) {
    conditions.push(gte(traces.createdAt, query.from));
  }
  if (query.to) {
    conditions.push(lte(traces.createdAt, query.to));
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    const searchCondition = or(
      ilike(traces.model, pattern),
      ilike(traces.sessionId, pattern),
    );
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  const whereClause = and(...conditions);

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(traces)
      .where(whereClause)
      .orderBy(desc(traces.createdAt))
      .limit(query.limit)
      .offset(query.offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(traces)
      .where(whereClause),
  ]);

  const total = countRows[0]?.count ?? 0;

  return {
    data: rows,
    pagination: {
      total,
      limit: query.limit,
      offset: query.offset,
      hasMore: query.offset + rows.length < total,
    },
  };
}

export async function getTraceById(
  userId: string,
  traceId: string,
): Promise<TraceDetailResponse> {
  const workspaceIds = await resolveOwnedWorkspaceIds(userId);
  if (workspaceIds.length === 0) {
    throw AppError.notFound('Trace not found');
  }

  const trace = await db.query.traces.findFirst({
    where: and(eq(traces.id, traceId), inArray(traces.workspaceId, workspaceIds)),
    with: {
      advisorReports: true,
    },
  });

  if (!trace) {
    throw AppError.notFound('Trace not found');
  }

  return { trace };
}

export async function getOverviewMetrics(
  userId: string,
  query: OverviewMetricsQuery,
): Promise<OverviewMetricsResponse> {
  const workspaceIds = await resolveOwnedWorkspaceIds(userId, query.workspaceId);
  const emptyResponse: OverviewMetricsResponse = {
    windowDays: query.days,
    kpis: {
      totalRequests: 0,
      blockedRequests: 0,
      redactedRequests: 0,
      hitlPendingRequests: 0,
      blockRatePercent: 0,
      totalPromptTokens: 0,
      totalCompletionTokens: 0,
      totalTokens: 0,
      totalCostUsd: 0,
      avgLatencyMs: 0,
      avgRiskScore: 0,
    },
    dailyTrend: [],
    riskBreakdown: {
      byVerdict: {
        allow: 0,
        block: 0,
        redacted: 0,
        hitl_pending: 0,
      },
      byRiskTier: {
        low: 0,
        medium: 0,
        high: 0,
        critical: 0,
      },
      topTriggeredRules: [],
    },
  };

  if (workspaceIds.length === 0) {
    return emptyResponse;
  }

  const sinceDate = new Date(Date.now() - query.days * 24 * 60 * 60 * 1000);
  const windowWhere = and(
    inArray(traces.workspaceId, workspaceIds),
    gte(traces.createdAt, sinceDate),
  );

  const [kpiRows, dailyRows, ruleRows] = await Promise.all([
    db
      .select({
        totalRequests: sql<number>`count(*)::int`,
        blockedRequests: sql<number>`count(*) filter (where ${traces.verdict} = 'block')::int`,
        redactedRequests: sql<number>`count(*) filter (where ${traces.verdict} = 'redacted')::int`,
        hitlPendingRequests: sql<number>`count(*) filter (where ${traces.verdict} = 'hitl_pending')::int`,
        allowRequests: sql<number>`count(*) filter (where ${traces.verdict} = 'allow')::int`,
        totalPromptTokens: sql<number>`coalesce(sum(${traces.promptTokens}), 0)::int`,
        totalCompletionTokens: sql<number>`coalesce(sum(${traces.completionTokens}), 0)::int`,
        totalCostUsd: sql<string>`coalesce(sum(${traces.costUsd}), 0)::text`,
        avgLatencyMs: sql<number>`coalesce(round(avg(${traces.latencyMs})), 0)::int`,
        avgRiskScore: sql<string>`coalesce(round(avg(${traces.riskScore}), 2), 0)::text`,
        lowRisk: sql<number>`count(*) filter (where ${traces.riskScore} < 0.25)::int`,
        mediumRisk: sql<number>`count(*) filter (where ${traces.riskScore} >= 0.25 and ${traces.riskScore} < 0.50)::int`,
        highRisk: sql<number>`count(*) filter (where ${traces.riskScore} >= 0.50 and ${traces.riskScore} < 0.80)::int`,
        criticalRisk: sql<number>`count(*) filter (where ${traces.riskScore} >= 0.80)::int`,
      })
      .from(traces)
      .where(windowWhere),

    db
      .select({
        date: sql<string>`to_char(date_trunc('day', ${traces.createdAt}), 'YYYY-MM-DD')`,
        requests: sql<number>`count(*)::int`,
        blocked: sql<number>`count(*) filter (where ${traces.verdict} = 'block')::int`,
        promptTokens: sql<number>`coalesce(sum(${traces.promptTokens}), 0)::int`,
        completionTokens: sql<number>`coalesce(sum(${traces.completionTokens}), 0)::int`,
        costUsd: sql<string>`coalesce(sum(${traces.costUsd}), 0)::text`,
      })
      .from(traces)
      .where(windowWhere)
      .groupBy(sql`date_trunc('day', ${traces.createdAt})`)
      .orderBy(sql`date_trunc('day', ${traces.createdAt}) asc`),

    db
      .select({
        triggeredRules: traces.triggeredRules,
      })
      .from(traces)
      .where(windowWhere)
      .orderBy(desc(traces.createdAt))
      .limit(500),
  ]);

  const summary = kpiRows[0];
  if (!summary || summary.totalRequests === 0) {
    return emptyResponse;
  }

  const totalTokens = summary.totalPromptTokens + summary.totalCompletionTokens;
  const blockRatePercent = Number(
    ((summary.blockedRequests / summary.totalRequests) * 100).toFixed(2),
  );

  const ruleCounter = new Map<string, { rule: string; category: string; count: number }>();
  for (const row of ruleRows) {
    if (!Array.isArray(row.triggeredRules)) {
      continue;
    }
    for (const triggered of row.triggeredRules) {
      const key = `${triggered.category}::${triggered.rule}`;
      const existing = ruleCounter.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        ruleCounter.set(key, {
          rule: triggered.rule,
          category: triggered.category,
          count: 1,
        });
      }
    }
  }

  const topTriggeredRules = Array.from(ruleCounter.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const dailyTrend: DailyMetricPoint[] = dailyRows.map((row) => ({
    date: row.date,
    requests: row.requests,
    blocked: row.blocked,
    promptTokens: row.promptTokens,
    completionTokens: row.completionTokens,
    totalTokens: row.promptTokens + row.completionTokens,
    costUsd: Number(Number(row.costUsd).toFixed(6)),
  }));

  return {
    windowDays: query.days,
    kpis: {
      totalRequests: summary.totalRequests,
      blockedRequests: summary.blockedRequests,
      redactedRequests: summary.redactedRequests,
      hitlPendingRequests: summary.hitlPendingRequests,
      blockRatePercent,
      totalPromptTokens: summary.totalPromptTokens,
      totalCompletionTokens: summary.totalCompletionTokens,
      totalTokens,
      totalCostUsd: Number(Number(summary.totalCostUsd).toFixed(6)),
      avgLatencyMs: summary.avgLatencyMs,
      avgRiskScore: Number(Number(summary.avgRiskScore).toFixed(2)),
    },
    dailyTrend,
    riskBreakdown: {
      byVerdict: {
        allow: summary.allowRequests,
        block: summary.blockedRequests,
        redacted: summary.redactedRequests,
        hitl_pending: summary.hitlPendingRequests,
      },
      byRiskTier: {
        low: summary.lowRisk,
        medium: summary.mediumRisk,
        high: summary.highRisk,
        critical: summary.criticalRisk,
      },
      topTriggeredRules,
    },
  };
}
