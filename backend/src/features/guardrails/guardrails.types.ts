import type { Policy, TraceToolCall, TriggeredRule } from '../../db/schema';

export interface PromptInjectionResult {
  score: number;
  triggeredRules: TriggeredRule[];
}

export interface PiiRedactionResult<T> {
  sanitized: T;
  redactedCount: number;
  triggeredRules: TriggeredRule[];
}

export interface ToolFirewallResult {
  blocked: boolean;
  hitlRequired: boolean;
  riskScore: number;
  triggeredRules: TriggeredRule[];
}

export interface LoopDetectionInput {
  workspaceId: string;
  sessionId: string | null;
  toolCalls: TraceToolCall[];
  loopDetectionLimit: number;
}

export interface LoopDetectionResult {
  loopDetected: boolean;
  maxRepeatCount: number;
  riskScore: number;
  triggeredRules: TriggeredRule[];
}

export interface InputGuardrailsResult<T> {
  sanitizedInput: T;
  redactedCount: number;
  riskScore: number;
  shouldBlock: boolean;
  triggeredRules: TriggeredRule[];
}

export type PolicyGuardrailFields = Pick<
  Policy,
  | 'piiRedactionEnabled'
  | 'blockPromptInjection'
  | 'loopDetectionLimit'
  | 'maxTokensPerRequest'
  | 'blockedTools'
  | 'hitlTools'
>;
