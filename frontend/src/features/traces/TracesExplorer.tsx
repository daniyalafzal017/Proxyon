'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, RefreshCw, Search, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { VerdictBadge } from '@/components/ui/verdict-badge';
import { getApiErrorMessage } from '@/lib/api';
import { TraceDetailSheet } from './TraceDetailSheet';
import { fetchTraces, runTrafficSimulator } from './traces.api';
import type { TraceRecord, TraceVerdict } from './traces.types';

const PAGE_SIZE = 20;

const SELECT_CLASS =
  'h-9 rounded-md border border-[#27272A] bg-[#09090B] px-3 text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-zinc-400';

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function TracesExplorer() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const initialTraceId = searchParams.get('traceId');

  const simulatorMutation = useMutation({
    mutationFn: runTrafficSimulator,
    onSuccess: async (res) => {
      toast.success(`Simulated ${res.insertedCount} traces`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['traces'] }),
        queryClient.invalidateQueries({ queryKey: ['overview-metrics'] }),
        queryClient.invalidateQueries({ queryKey: ['flagged-alerts'] }),
      ]);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to run traffic simulator'));
    },
  });

  const [search, setSearch] = React.useState('');
  const [verdict, setVerdict] = React.useState<TraceVerdict | 'all'>('all');
  const [model, setModel] = React.useState<string>('all');
  const [minRisk, setMinRisk] = React.useState<string>('0');
  const [offset, setOffset] = React.useState(0);

  const [selectedTraceId, setSelectedTraceId] = React.useState<string | null>(
    initialTraceId,
  );
  const [selectedTracePreview, setSelectedTracePreview] =
    React.useState<TraceRecord | null>(null);

  React.useEffect(() => {
    if (initialTraceId) {
      setSelectedTraceId(initialTraceId);
    }
  }, [initialTraceId]);

  const filters = React.useMemo(
    () => ({
      search: search.trim() || undefined,
      verdict: verdict === 'all' ? undefined : verdict,
      model: model === 'all' ? undefined : model,
      minRisk: Number(minRisk) > 0 ? Number(minRisk) : undefined,
      limit: PAGE_SIZE,
      offset,
    }),
    [search, verdict, model, minRisk, offset],
  );

  const tracesQuery = useQuery({
    queryKey: ['traces', filters],
    queryFn: () => fetchTraces(filters),
  });

  const rows = tracesQuery.data?.data ?? [];
  const pagination = tracesQuery.data?.pagination;

  function openTrace(trace: TraceRecord) {
    setSelectedTracePreview(trace);
    setSelectedTraceId(trace.id);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Live Traces
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Inspect every proxied LLM call, redaction diff, tool call, and AI Advisor report.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void tracesQuery.refetch()}
          disabled={tracesQuery.isFetching}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${tracesQuery.isFetching ? 'animate-spin' : ''}`}
          />
          Refresh
        </Button>
      </div>

      {/* Filter Bar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setOffset(0);
              }}
              placeholder="Search by model or session ID..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by verdict"
              value={verdict}
              onChange={(e) => {
                setVerdict(e.target.value as TraceVerdict | 'all');
                setOffset(0);
              }}
              className={SELECT_CLASS}
            >
              <option value="all">All Verdicts</option>
              <option value="allow">Allow</option>
              <option value="redacted">Redacted</option>
              <option value="block">Block</option>
              <option value="hitl_pending">HITL Pending</option>
            </select>

            <select
              aria-label="Filter by model"
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                setOffset(0);
              }}
              className={SELECT_CLASS}
            >
              <option value="all">All Models</option>
              <option value="gpt-4o">gpt-4o</option>
              <option value="gpt-4o-mini">gpt-4o-mini</option>
              <option value="claude-3-5-sonnet">claude-3-5-sonnet</option>
              <option value="gemini-2.5-pro">gemini-2.5-pro</option>
            </select>

            <select
              aria-label="Filter by minimum risk score"
              value={minRisk}
              onChange={(e) => {
                setMinRisk(e.target.value);
                setOffset(0);
              }}
              className={SELECT_CLASS}
            >
              <option value="0">Any Risk</option>
              <option value="0.25">Risk ≥ 0.25</option>
              <option value="0.5">Risk ≥ 0.50</option>
              <option value="0.8">Risk ≥ 0.80</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Traces Table */}
      <Card>
        <CardContent className="p-0">
          {tracesQuery.isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-10 text-center">
              <p className="text-sm text-zinc-300">No traces match your current filters.</p>
              <p className="mt-1 text-xs text-zinc-500">
                Clear filters or run the simulator to generate 6 realistic guardrail traces.
              </p>
              <Button
                type="button"
                size="sm"
                className="mt-4"
                onClick={() => simulatorMutation.mutate()}
                disabled={simulatorMutation.isPending}
              >
                {simulatorMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Simulating...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Simulate Agent Traffic
                  </>
                )}
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Time</TableHead>
                  <TableHead>Session</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead>Verdict</TableHead>
                  <TableHead className="text-right">Tokens</TableHead>
                  <TableHead className="text-right">Cost ($)</TableHead>
                  <TableHead className="text-right">Latency</TableHead>
                  <TableHead className="text-right">Risk</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((trace) => {
                  const riskNum = Number(trace.riskScore);
                  const riskColor =
                    riskNum >= 0.8
                      ? 'text-rose-400'
                      : riskNum >= 0.4
                        ? 'text-amber-400'
                        : 'text-emerald-400';

                  return (
                    <TableRow
                      key={trace.id}
                      onClick={() => openTrace(trace)}
                      className="cursor-pointer"
                    >
                      <TableCell className="whitespace-nowrap font-mono text-xs text-zinc-400">
                        {formatTimestamp(trace.createdAt)}
                      </TableCell>
                      <TableCell className="max-w-[160px] truncate font-mono text-xs text-zinc-300">
                        {trace.sessionId ?? '—'}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-zinc-200">
                        {trace.model}
                      </TableCell>
                      <TableCell>
                        <VerdictBadge
                          verdict={trace.verdict}
                          triggeredRules={trace.triggeredRules}
                        />
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-zinc-300">
                        {(trace.promptTokens + trace.completionTokens).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-zinc-300">
                        ${Number(trace.costUsd).toFixed(5)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-zinc-400">
                        {trace.latencyMs}ms
                      </TableCell>
                      <TableCell
                        className={`text-right font-mono text-xs font-semibold ${riskColor}`}
                      >
                        {riskNum.toFixed(2)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {pagination && pagination.total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>
            Showing {offset + 1}–{Math.min(offset + rows.length, pagination.total)} of{' '}
            {pagination.total} traces
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={offset === 0}
              onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!pagination.hasMore}
              onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Slide-over Detail Drawer */}
      <TraceDetailSheet
        traceId={selectedTraceId}
        initialTrace={selectedTracePreview}
        open={Boolean(selectedTraceId)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedTraceId(null);
            setSelectedTracePreview(null);
          }
        }}
      />
    </div>
  );
}
