'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Clock,
  Coins,
  Cpu,
  FlaskConical,
  Plug,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { VerdictBadge } from '@/components/ui/verdict-badge';
import { fetchOverviewMetrics, fetchTraces } from '@/features/traces/traces.api';

function formatCurrency(usd: number): string {
  if (usd === 0) return '$0.00';
  if (usd < 0.01) return `$${usd.toFixed(5)}`;
  return `$${usd.toFixed(4)}`;
}

function formatShortTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function OverviewDashboard() {
  const metricsQuery = useQuery({
    queryKey: ['overview-metrics'],
    queryFn: () => fetchOverviewMetrics(14),
  });

  const alertsQuery = useQuery({
    queryKey: ['flagged-alerts'],
    queryFn: () => fetchTraces({ minRisk: 0.25, limit: 6 }),
  });

  const metrics = metricsQuery.data;
  const kpis = metrics?.kpis;

  const loopCount = React.useMemo(() => {
    const rules = metrics?.riskBreakdown.topTriggeredRules ?? [];
    return rules
      .filter((r) => r.category === 'loop_detection')
      .reduce((sum, r) => sum + r.count, 0);
  }, [metrics]);

  const verdictChartData = React.useMemo(() => {
    const byVerdict = metrics?.riskBreakdown.byVerdict;
    if (!byVerdict) return [];

    const nonLoopBlocks = Math.max(0, byVerdict.block - loopCount);

    return [
      { name: 'allow', count: byVerdict.allow, color: '#10b981' },
      {
        name: 'redact',
        count: byVerdict.redacted + byVerdict.hitl_pending,
        color: '#f59e0b',
      },
      { name: 'block', count: nonLoopBlocks, color: '#f43f5e' },
      { name: 'loop_detected', count: loopCount, color: '#8b5cf6' },
    ];
  }, [metrics, loopCount]);

  const isRefreshing = metricsQuery.isFetching || alertsQuery.isFetching;

  return (
    <div className="space-y-8">
      {/* Header Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
            Overview
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Live telemetry, guardrail verdicts, and token spend across your gateway.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void metricsQuery.refetch();
              void alertsQuery.refetch();
            }}
            disabled={isRefreshing}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button asChild size="sm">
            <Link href="/dashboard/connect">
              <Plug className="h-3.5 w-3.5" />
              Connect Gateway
            </Link>
          </Button>
        </div>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {metricsQuery.isLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <Card key={i}>
              <CardHeader className="pb-2">
                <Skeleton className="h-3.5 w-24" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-28" />
                <Skeleton className="mt-2 h-3 w-20" />
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardDescription>Total Requests</CardDescription>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/90">
                  <Activity className="h-4 w-4 text-zinc-300" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-3xl font-semibold tracking-tight text-zinc-50">
                  {(kpis?.totalRequests ?? 0).toLocaleString()}
                </div>
                <p className="mt-1.5 text-xs text-zinc-500">
                  Last {metrics?.windowDays ?? 14} days
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardDescription>Total Spend</CardDescription>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10">
                  <Coins className="h-4 w-4 text-emerald-400" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-3xl font-semibold tracking-tight text-zinc-50">
                  {formatCurrency(kpis?.totalCostUsd ?? 0)}
                </div>
                <p className="mt-1.5 text-xs text-zinc-500">Calculated USD</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardDescription>Total Tokens</CardDescription>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-violet-500/20 bg-violet-500/10">
                  <Cpu className="h-4 w-4 text-violet-400" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-3xl font-semibold tracking-tight text-zinc-50">
                  {(kpis?.totalTokens ?? 0).toLocaleString()}
                </div>
                <p className="mt-1.5 font-mono text-[11px] text-zinc-500">
                  {(kpis?.totalPromptTokens ?? 0).toLocaleString()} in ·{' '}
                  {(kpis?.totalCompletionTokens ?? 0).toLocaleString()} out
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardDescription>Risks Blocked</CardDescription>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/20 bg-rose-500/10">
                  <ShieldAlert className="h-4 w-4 text-rose-400" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-3xl font-semibold tracking-tight text-rose-400">
                  {(kpis?.blockedRequests ?? 0).toLocaleString()}
                </div>
                <p className="mt-1.5 text-xs text-zinc-500">
                  {kpis?.blockRatePercent ?? 0}% block rate · {kpis?.redactedRequests ?? 0}{' '}
                  redacted
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardDescription>Avg Latency</CardDescription>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10">
                  <Clock className="h-4 w-4 text-amber-400" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="font-mono text-3xl font-semibold tracking-tight text-zinc-50">
                  {(kpis?.avgLatencyMs ?? 0).toLocaleString()}
                  <span className="ml-1 text-sm font-normal text-zinc-400">ms</span>
                </div>
                <p className="mt-1.5 text-xs text-zinc-500">
                  Avg risk score {kpis?.avgRiskScore?.toFixed(2) ?? '0.00'}
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Charts Row */}
      <div className="grid gap-5 xl:grid-cols-3">
        {/* Daily Cost & Token AreaChart */}
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Daily Cost & Token Consumption</CardTitle>
            <CardDescription>
              Token volume and USD spend across live proxied LLM calls
            </CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            {metricsQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : !metrics || metrics.dailyTrend.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[#27272A] bg-[#09090B]/50 p-6 text-center">
                <p className="text-sm font-medium text-zinc-200">No gateway traffic yet</p>
                <p className="mt-1 max-w-md text-xs text-zinc-500">
                  Point your OpenAI, Python, or LangChain client to your workspace gateway URL
                  to stream live metrics here.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <Button asChild size="sm">
                    <Link href="/dashboard/connect">
                      <Plug className="h-3.5 w-3.5" />
                      Connect SDK
                    </Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/dashboard/red-team">
                      <FlaskConical className="h-3.5 w-3.5" />
                      Open Red-Team Sandbox
                    </Link>
                  </Button>
                </div>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={metrics.dailyTrend}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="tokensGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="costGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272A" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    yAxisId="tokens"
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)
                    }
                  />
                  <YAxis
                    yAxisId="cost"
                    orientation="right"
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) => `$${v.toFixed(3)}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111113',
                      border: '1px solid #27272A',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#fafafa',
                    }}
                  />
                  <Area
                    yAxisId="tokens"
                    type="monotone"
                    dataKey="totalTokens"
                    name="Total Tokens"
                    stroke="#10b981"
                    strokeWidth={2}
                    fill="url(#tokensGradient)"
                  />
                  <Area
                    yAxisId="cost"
                    type="monotone"
                    dataKey="costUsd"
                    name="Cost (USD)"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    fill="url(#costGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Verdict & Risk Breakdown BarChart */}
        <Card>
          <CardHeader>
            <CardTitle>Verdict Breakdown</CardTitle>
            <CardDescription>
              Guardrail decisions across allow, redact, block, and loops
            </CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            {metricsQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : !metrics || metrics.kpis.totalRequests === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[#27272A] bg-[#09090B]/50 text-xs text-zinc-500">
                Waiting for first proxied request
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={verdictChartData}
                  layout="vertical"
                  margin={{ top: 8, right: 16, left: 16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272A" horizontal={false} />
                  <XAxis
                    type="number"
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke="#a1a1aa"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={92}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(39,39,42,0.4)' }}
                    contentStyle={{
                      backgroundColor: '#111113',
                      border: '1px solid #27272A',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#fafafa',
                    }}
                  />
                  <Bar dataKey="count" name="Traces" radius={[0, 6, 6, 0]} barSize={26}>
                    {verdictChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Flagged Alerts */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              Recent Flagged Alerts
            </CardTitle>
            <CardDescription className="mt-1">
              High-risk traces, redactions, and blocked attacks — click any alert to inspect
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/traces">
              View all traces
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {alertsQuery.isLoading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : !alertsQuery.data || alertsQuery.data.data.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#27272A] bg-[#09090B]/50 p-8 text-center">
              <p className="text-sm font-medium text-zinc-300">No flagged alerts</p>
              <p className="mt-1 text-xs text-zinc-500">
                When AegisTrace blocks a prompt injection, redacts PII, or halts a dangerous tool
                call, it will appear here in real time.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#27272A]/70">
              {alertsQuery.data.data.map((trace) => {
                const topRule = trace.triggeredRules[0];
                return (
                  <Link
                    key={trace.id}
                    href={`/dashboard/traces?traceId=${trace.id}`}
                    className="flex flex-col gap-2 py-3.5 transition-colors hover:bg-zinc-900/60 sm:flex-row sm:items-center sm:justify-between sm:rounded-lg sm:px-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <VerdictBadge
                        verdict={trace.verdict}
                        triggeredRules={trace.triggeredRules}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-100">
                          {topRule?.detail ?? topRule?.rule ?? 'Elevated risk trace'}
                        </p>
                        <p className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-zinc-500">
                          <span>{trace.model}</span>
                          <span>·</span>
                          <span>{trace.sessionId ?? 'no-session'}</span>
                          <span>·</span>
                          <span>{formatShortTime(trace.createdAt)}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-xs text-zinc-300">
                        risk {Number(trace.riskScore).toFixed(2)}
                      </span>
                      <ArrowUpRight className="h-4 w-4 text-zinc-500" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
