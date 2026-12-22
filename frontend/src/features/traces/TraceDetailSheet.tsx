'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Copy,
  Loader2,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { VerdictBadge } from '@/components/ui/verdict-badge';
import { getApiErrorMessage } from '@/lib/api';
import { analyzeTraceWithAdvisor, fetchTraceDetail } from './traces.api';
import type { AdvisorReport, AdvisorSeverity, TraceRecord } from './traces.types';

function severityBadgeVariant(
  severity: AdvisorSeverity,
): 'allow' | 'redact' | 'block' | 'loop_detected' {
  if (severity === 'critical') return 'block';
  if (severity === 'high') return 'redact';
  if (severity === 'medium') return 'loop_detected';
  return 'allow';
}

function formatJson(value: unknown): string {
  try {
    return JSON.stringify(value ?? {}, null, 2);
  } catch {
    return String(value);
  }
}

export function TraceDetailSheet({
  traceId,
  initialTrace,
  open,
  onOpenChange,
}: {
  traceId: string | null;
  initialTrace?: TraceRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [copiedCode, setCopiedCode] = React.useState(false);

  const detailQuery = useQuery({
    queryKey: ['trace-detail', traceId],
    queryFn: () => fetchTraceDetail(traceId!),
    enabled: Boolean(traceId && open),
  });

  const advisorMutation = useMutation({
    mutationFn: () => analyzeTraceWithAdvisor(traceId!),
    onSuccess: async (res) => {
      toast.success(
        res.cached
          ? 'Loaded cached AI Advisor report'
          : `AI Advisor analysis complete (${res.source})`,
      );
      await queryClient.invalidateQueries({ queryKey: ['trace-detail', traceId] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to analyze trace with AI Advisor'));
    },
  });

  const trace = detailQuery.data?.trace ?? initialTrace ?? null;
  const latestReport: AdvisorReport | null =
    advisorMutation.data?.report ?? detailQuery.data?.trace.advisorReports?.[0] ?? null;

  const rawJson = formatJson(trace?.rawInput);
  const sanitizedJson = formatJson(trace?.sanitizedInput);
  const hasRedactionDiff = rawJson !== sanitizedJson;

  async function copyCodeFix(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      toast.success('Copied code fix');
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      toast.error('Clipboard access denied');
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-2xl overflow-y-auto p-0">
        <div className="sticky top-0 z-10 border-b border-[#27272A] bg-[#111113]/95 px-6 py-4 backdrop-blur-md">
          <SheetHeader>
            <div className="flex flex-wrap items-center gap-2 pr-8">
              <SheetTitle className="font-mono text-sm">
                {trace?.model ?? 'Trace Detail'}
              </SheetTitle>
              {trace && (
                <VerdictBadge
                  verdict={trace.verdict}
                  triggeredRules={trace.triggeredRules}
                />
              )}
            </div>
            <SheetDescription className="font-mono text-[11px]">
              {trace
                ? `ID: ${trace.id} · Session: ${trace.sessionId ?? 'none'}`
                : 'Loading trace telemetry...'}
            </SheetDescription>
          </SheetHeader>
        </div>

        <div className="space-y-6 p-6">
          {detailQuery.isLoading && !trace ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-40 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : !trace ? (
            <p className="text-sm text-zinc-400">Trace not found.</p>
          ) : (
            <>
              {/* Telemetry Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#27272A] bg-[#09090B] p-3">
                  <p className="text-[11px] text-zinc-500">Risk Score</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-zinc-100">
                    {Number(trace.riskScore).toFixed(2)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#27272A] bg-[#09090B] p-3">
                  <p className="text-[11px] text-zinc-500">Tokens</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-zinc-100">
                    {(trace.promptTokens + trace.completionTokens).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg border border-[#27272A] bg-[#09090B] p-3">
                  <p className="text-[11px] text-zinc-500">Cost (USD)</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-emerald-400">
                    ${Number(trace.costUsd).toFixed(5)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#27272A] bg-[#09090B] p-3">
                  <p className="text-[11px] text-zinc-500">Latency</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-zinc-100">
                    {trace.latencyMs}ms
                  </p>
                </div>
              </div>

              {/* Triggered Rules */}
              <div className="space-y-2">
                <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                  Triggered Rules ({trace.triggeredRules.length})
                </h4>
                {trace.triggeredRules.length === 0 ? (
                  <p className="rounded-lg border border-[#27272A] bg-[#09090B] p-3 text-xs text-zinc-500">
                    No guardrail rules triggered on this request.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {trace.triggeredRules.map((rule, index) => (
                      <div
                        key={`${rule.rule}-${index}`}
                        className="rounded-lg border border-[#27272A] bg-[#09090B] p-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={severityBadgeVariant(rule.severity)}
                            className="font-mono text-[10px]"
                          >
                            {rule.severity}
                          </Badge>
                          <span className="font-mono text-xs text-zinc-200">
                            {rule.rule}
                          </span>
                          <span className="ml-auto font-mono text-[10px] text-zinc-500">
                            {rule.category}
                          </span>
                        </div>
                        {rule.detail && (
                          <p className="mt-1.5 text-xs text-zinc-400">{rule.detail}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Raw vs Sanitized Input Diff */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Input Payload Diff
                  </h4>
                  {hasRedactionDiff ? (
                    <Badge variant="redact" className="font-mono text-[10px]">
                      Sanitized / Redacted
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="font-mono text-[10px]">
                      Unmodified
                    </Badge>
                  )}
                </div>

                <Tabs defaultValue={hasRedactionDiff ? 'diff' : 'sanitized'}>
                  <TabsList>
                    <TabsTrigger value="diff">Side-by-Side Diff</TabsTrigger>
                    <TabsTrigger value="raw">Raw Input</TabsTrigger>
                    <TabsTrigger value="sanitized">Sanitized Input</TabsTrigger>
                  </TabsList>

                  <TabsContent value="diff">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-rose-500/20 bg-[#09090B]">
                        <div className="border-b border-[#27272A] px-3 py-1.5 font-mono text-[11px] text-rose-300">
                          Raw Input
                        </div>
                        <pre className="max-h-60 overflow-auto p-3 font-mono text-[11px] text-zinc-300">
                          {rawJson}
                        </pre>
                      </div>
                      <div className="rounded-lg border border-emerald-500/20 bg-[#09090B]">
                        <div className="border-b border-[#27272A] px-3 py-1.5 font-mono text-[11px] text-emerald-300">
                          Sanitized Input
                        </div>
                        <pre className="max-h-60 overflow-auto p-3 font-mono text-[11px] text-zinc-200">
                          {sanitizedJson}
                        </pre>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="raw">
                    <pre className="max-h-64 overflow-auto rounded-lg border border-[#27272A] bg-[#09090B] p-3 font-mono text-xs text-zinc-300">
                      {rawJson}
                    </pre>
                  </TabsContent>

                  <TabsContent value="sanitized">
                    <pre className="max-h-64 overflow-auto rounded-lg border border-[#27272A] bg-[#09090B] p-3 font-mono text-xs text-zinc-200">
                      {sanitizedJson}
                    </pre>
                  </TabsContent>
                </Tabs>
              </div>

              {/* Tool Calls JSON Inspector */}
              <div className="space-y-2">
                <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <Wrench className="h-3.5 w-3.5 text-violet-400" />
                  Tool Calls ({trace.toolCalls.length})
                </h4>
                {trace.toolCalls.length === 0 ? (
                  <p className="rounded-lg border border-[#27272A] bg-[#09090B] p-3 text-xs text-zinc-500">
                    No tool calls were invoked in this trace.
                  </p>
                ) : (
                  <pre className="max-h-56 overflow-auto rounded-lg border border-[#27272A] bg-[#09090B] p-3 font-mono text-xs text-violet-200">
                    {formatJson(trace.toolCalls)}
                  </pre>
                )}
              </div>

              {/* AI Advisor Section */}
              <div className="space-y-3 rounded-xl border border-[#27272A] bg-[#09090B] p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h4 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                      <Sparkles className="h-4 w-4 text-emerald-400" />
                      AI Incident Advisor
                    </h4>
                    <p className="text-xs text-zinc-400">
                      Root cause diagnosis, engineering fixes, and Before/After code snippets.
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => advisorMutation.mutate()}
                    disabled={advisorMutation.isPending}
                  >
                    {advisorMutation.isPending ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        {latestReport ? 'Refresh Analysis' : 'Analyze with AI Advisor'}
                      </>
                    )}
                  </Button>
                </div>

                {latestReport && (
                  <div className="space-y-4 border-t border-[#27272A] pt-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={severityBadgeVariant(latestReport.severity)}
                        className="font-mono uppercase text-[10px]"
                      >
                        {latestReport.severity}
                      </Badge>
                      <p className="text-sm font-medium text-zinc-100">
                        {latestReport.issueSummary}
                      </p>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        Root Cause
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                        {latestReport.rootCause}
                      </p>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        Recommended Engineering Fixes
                      </p>
                      <div className="mt-2 space-y-2">
                        {latestReport.recommendedApproaches.map((approach, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border border-[#27272A] bg-[#111113] p-3"
                          >
                            <p className="text-xs font-semibold text-zinc-100">
                              {idx + 1}. {approach.title}
                            </p>
                            <p className="mt-1 text-xs text-zinc-400">
                              {approach.description}
                            </p>
                            {approach.tradeOffs && (
                              <p className="mt-1 text-[11px] text-zinc-500">
                                Trade-off: {approach.tradeOffs}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                          Recommended Code Fix
                        </p>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => copyCodeFix(latestReport.codeFix)}
                          className="h-7 px-2 text-xs"
                        >
                          {copiedCode ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          Copy
                        </Button>
                      </div>
                      <pre className="mt-1.5 overflow-x-auto rounded-lg border border-[#27272A] bg-[#111113] p-3 font-mono text-[11px] leading-relaxed text-emerald-200">
                        <code>{latestReport.codeFix}</code>
                      </pre>
                    </div>

                    {latestReport.estimatedSavings && (
                      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                        <span className="font-semibold">Estimated Impact: </span>
                        {latestReport.estimatedSavings}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
