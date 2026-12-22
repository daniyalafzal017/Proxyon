import { Badge } from '@/components/ui/badge';
import type { TraceVerdict, TriggeredRule } from '@/features/traces/traces.types';

export function resolveDisplayVerdict(
  verdict: TraceVerdict,
  triggeredRules?: TriggeredRule[],
): 'allow' | 'redact' | 'block' | 'loop_detected' {
  const hasLoop = triggeredRules?.some((r) => r.category === 'loop_detection');
  if (hasLoop) {
    return 'loop_detected';
  }
  if (verdict === 'block') {
    return 'block';
  }
  if (verdict === 'redacted' || verdict === 'hitl_pending') {
    return 'redact';
  }
  return 'allow';
}

export function VerdictBadge({
  verdict,
  triggeredRules,
}: {
  verdict: TraceVerdict;
  triggeredRules?: TriggeredRule[];
}) {
  const display = resolveDisplayVerdict(verdict, triggeredRules);

  const labelMap: Record<typeof display, string> = {
    allow: 'allow',
    redact: verdict === 'hitl_pending' ? 'hitl' : 'redact',
    block: 'block',
    loop_detected: 'loop_detected',
  };

  return (
    <Badge variant={display} className="font-mono text-[11px]">
      {labelMap[display]}
    </Badge>
  );
}
