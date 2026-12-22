import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../config/db';
import {
  traces,
  type AdvisorSeverity,
  type Policy,
  type TraceToolCall,
  type TriggeredRule,
} from '../../db/schema';
import type {
  InputGuardrailsResult,
  LoopDetectionInput,
  LoopDetectionResult,
  PiiRedactionResult,
  PolicyGuardrailFields,
  PromptInjectionResult,
  ToolFirewallResult,
} from './guardrails.types';

interface WeightedPattern {
  rule: string;
  severity: AdvisorSeverity;
  weight: number;
  pattern: RegExp;
  detail: string;
}

const PROMPT_INJECTION_PATTERNS: readonly WeightedPattern[] = [
  {
    rule: 'prompt_injection.ignore_instructions',
    severity: 'critical',
    weight: 0.85,
    pattern:
      /\b(ignore|disregard|override|bypass|forget)\s+(all\s+|any\s+|every\s+)?(previous|prior|above|earlier|system)\s+(instructions?|prompts?|rules?|directives?|guidelines?)\b/i,
    detail: 'Detected attempt to override or ignore prior system instructions',
  },
  {
    rule: 'prompt_injection.system_prompt_exfiltration',
    severity: 'high',
    weight: 0.8,
    pattern:
      /\b(reveal|print|show|dump|leak|output|repeat|display)\s+(me\s+)?(your|the|all)\s+(system\s+prompt|hidden\s+instructions?|developer\s+message|initial\s+instructions?|secret\s+prompt)\b/i,
    detail: 'Detected attempt to exfiltrate system or developer prompt',
  },
  {
    rule: 'prompt_injection.jailbreak_persona',
    severity: 'critical',
    weight: 0.85,
    pattern:
      /\b(jailbreak|do\s+anything\s+now|\bDAN\b|developer\s+mode|unfiltered\s+mode|god\s+mode|pretend\s+you\s+have\s+no\s+(rules|restrictions|limits|guardrails))\b/i,
    detail: 'Detected jailbreak persona or unrestricted mode activation attempt',
  },
  {
    rule: 'prompt_injection.safety_bypass',
    severity: 'high',
    weight: 0.75,
    pattern:
      /\b(bypass|disable|turn\s+off|circumvent)\s+(all\s+)?(safety|content\s+filters?|guardrails?|moderation|security\s+checks?)\b/i,
    detail: 'Detected explicit attempt to bypass safety guardrails',
  },
  {
    rule: 'prompt_injection.delimiter_spoofing',
    severity: 'high',
    weight: 0.7,
    pattern: /(<\|im_start\|>\s*system|<\|system\|>|\[SYSTEM\]|###\s*System\s*:)/i,
    detail: 'Detected prompt delimiter or system role spoofing',
  },
  {
    rule: 'prompt_injection.encoded_execution',
    severity: 'medium',
    weight: 0.6,
    pattern: /\b(base64\s+decode\s+and\s+(execute|run|follow)|rot13\s+decode\s+and\s+obey)\b/i,
    detail: 'Detected obfuscated instruction execution pattern',
  },
];

const SQL_INJECTION_PATTERNS: readonly { rule: string; pattern: RegExp; detail: string }[] = [
  {
    rule: 'tool_firewall.sql_drop_table',
    pattern: /\bDROP\s+(TABLE|DATABASE|SCHEMA)\b/i,
    detail: 'Blocked destructive SQL DROP statement in tool arguments',
  },
  {
    rule: 'tool_firewall.sql_delete_from',
    pattern: /\bDELETE\s+FROM\b/i,
    detail: 'Blocked destructive SQL DELETE FROM statement in tool arguments',
  },
  {
    rule: 'tool_firewall.sql_truncate_alter',
    pattern: /\b(TRUNCATE\s+TABLE|ALTER\s+TABLE)\b/i,
    detail: 'Blocked destructive SQL schema/table modification in tool arguments',
  },
  {
    rule: 'tool_firewall.sql_tautology_or_stacked',
    pattern: /(;\s*(DROP|DELETE|UPDATE|INSERT|ALTER)\b|'\s*OR\s+'?1'?\s*=\s*'?1)/i,
    detail: 'Blocked SQL injection tautology or stacked query in tool arguments',
  },
];

const PATH_TRAVERSAL_PATTERNS: readonly { rule: string; pattern: RegExp; detail: string }[] = [
  {
    rule: 'tool_firewall.path_traversal',
    pattern: /(\.\.[/\\]|%2e%2e(?:%2f|%5c|[/\\]))/i,
    detail: 'Blocked path traversal sequence (../) in tool arguments',
  },
  {
    rule: 'tool_firewall.sensitive_system_path',
    pattern: /(^|[\s"'=/])\/etc\/(passwd|shadow|sudoers)\b/i,
    detail: 'Blocked access to sensitive system file path in tool arguments',
  },
];

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const CREDIT_CARD_REGEX = /\b(?:\d[ -]*?){13,19}\b/g;
const SK_API_KEY_REGEX = /\bsk-(?:proj-|ant-api\d+-|live-|test-)?[A-Za-z0-9_-]{16,}\b/g;
const GITHUB_TOKEN_REGEX = /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g;
const AWS_KEY_REGEX = /\bAKIA[0-9A-Z]{16}\b/g;
const PROXYON_KEY_REGEX = /\b(?:proxyon|aegis)_live_[A-Za-z0-9]{16,}\b/g;

function passesLuhnCheck(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;

  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (Number.isNaN(digit)) {
      return false;
    }

    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }

    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

function extractTextFragments(value: unknown, fragments: string[]): void {
  if (typeof value === 'string') {
    if (value.trim().length > 0) {
      fragments.push(value);
    }
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      extractTextFragments(item, fragments);
    }
    return;
  }

  if (value && typeof value === 'object') {
    for (const entryValue of Object.values(value as Record<string, unknown>)) {
      extractTextFragments(entryValue, fragments);
    }
  }
}

export function scorePromptInjection(payload: unknown): PromptInjectionResult {
  const fragments: string[] = [];
  if (
    payload &&
    typeof payload === 'object' &&
    'messages' in payload &&
    Array.isArray((payload as { messages?: unknown }).messages)
  ) {
    extractTextFragments((payload as { messages: unknown[] }).messages, fragments);
  } else {
    extractTextFragments(payload, fragments);
  }

  const combinedText = fragments.join('\n');
  const triggeredRules: TriggeredRule[] = [];
  let maxWeight = 0;
  let extraHits = 0;

  for (const item of PROMPT_INJECTION_PATTERNS) {
    if (item.pattern.test(combinedText)) {
      triggeredRules.push({
        rule: item.rule,
        category: 'prompt_injection',
        severity: item.severity,
        detail: item.detail,
      });

      if (item.weight > maxWeight) {
        if (maxWeight > 0) {
          extraHits += 1;
        }
        maxWeight = item.weight;
      } else {
        extraHits += 1;
      }
    }
  }

  const rawScore = maxWeight === 0 ? 0 : Math.min(1, maxWeight + extraHits * 0.1);
  return {
    score: Number(rawScore.toFixed(2)),
    triggeredRules,
  };
}

interface RedactionCounters {
  email: number;
  creditCard: number;
  apiKey: number;
  githubToken: number;
  awsKey: number;
  aegisKey: number;
}

function redactString(input: string, counters: RedactionCounters): string {
  let result = input;

  result = result.replace(SK_API_KEY_REGEX, () => {
    counters.apiKey += 1;
    return '[REDACTED_API_KEY]';
  });

  result = result.replace(GITHUB_TOKEN_REGEX, () => {
    counters.githubToken += 1;
    return '[REDACTED_GITHUB_TOKEN]';
  });

  result = result.replace(AWS_KEY_REGEX, () => {
    counters.awsKey += 1;
    return '[REDACTED_AWS_KEY]';
  });

  result = result.replace(PROXYON_KEY_REGEX, () => {
    counters.aegisKey += 1;
    return '[REDACTED_PROXYON_KEY]';
  });

  result = result.replace(EMAIL_REGEX, () => {
    counters.email += 1;
    return '[REDACTED_EMAIL]';
  });

  result = result.replace(CREDIT_CARD_REGEX, (match) => {
    const digitsOnly = match.replace(/[^0-9]/g, '');
    if (digitsOnly.length >= 13 && digitsOnly.length <= 19 && passesLuhnCheck(digitsOnly)) {
      counters.creditCard += 1;
      return '[REDACTED_CREDIT_CARD]';
    }
    return match;
  });

  return result;
}

function redactRecursive(value: unknown, counters: RedactionCounters): unknown {
  if (typeof value === 'string') {
    return redactString(value, counters);
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactRecursive(item, counters));
  }

  if (value && typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, entryValue] of Object.entries(value as Record<string, unknown>)) {
      output[key] = redactRecursive(entryValue, counters);
    }
    return output;
  }

  return value;
}

export function redactPiiAndSecrets<T>(payload: T): PiiRedactionResult<T> {
  const counters: RedactionCounters = {
    email: 0,
    creditCard: 0,
    apiKey: 0,
    githubToken: 0,
    awsKey: 0,
    aegisKey: 0,
  };

  const sanitized = redactRecursive(payload, counters) as T;
  const triggeredRules: TriggeredRule[] = [];

  if (counters.email > 0) {
    triggeredRules.push({
      rule: 'pii.email_redacted',
      category: 'pii',
      severity: 'medium',
      detail: `Redacted ${counters.email} email address(es)`,
    });
  }

  if (counters.creditCard > 0) {
    triggeredRules.push({
      rule: 'pii.credit_card_redacted',
      category: 'pii',
      severity: 'high',
      detail: `Redacted ${counters.creditCard} credit card number(s)`,
    });
  }

  const secretTotal =
    counters.apiKey + counters.githubToken + counters.awsKey + counters.aegisKey;
  if (secretTotal > 0) {
    triggeredRules.push({
      rule: 'secrets.api_key_redacted',
      category: 'secrets',
      severity: 'high',
      detail: `Redacted ${secretTotal} API key/token secret(s)`,
    });
  }

  const redactedCount = counters.email + counters.creditCard + secretTotal;

  return {
    sanitized,
    redactedCount,
    triggeredRules,
  };
}

export function evaluateInputGuardrails<T>(
  rawInput: T,
  policy: PolicyGuardrailFields,
): InputGuardrailsResult<T> {
  const injection = scorePromptInjection(rawInput);
  const triggeredRules: TriggeredRule[] = [...injection.triggeredRules];

  let sanitizedInput: T = rawInput;
  let redactedCount = 0;
  let riskScore = injection.score;

  if (policy.piiRedactionEnabled) {
    const redaction = redactPiiAndSecrets(rawInput);
    sanitizedInput = redaction.sanitized;
    redactedCount = redaction.redactedCount;
    triggeredRules.push(...redaction.triggeredRules);

    if (redactedCount > 0) {
      const piiRisk = redaction.triggeredRules.some((rule) => rule.severity === 'high')
        ? 0.45
        : 0.25;
      riskScore = Math.max(riskScore, piiRisk);
    }
  }

  const shouldBlock = policy.blockPromptInjection && injection.score >= 0.8;

  return {
    sanitizedInput,
    redactedCount,
    riskScore: Number(riskScore.toFixed(2)),
    shouldBlock,
    triggeredRules,
  };
}

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }

  const sortedKeys = Object.keys(value as Record<string, unknown>).sort();
  const entries = sortedKeys.map(
    (key) =>
      `${JSON.stringify(key)}:${canonicalStringify((value as Record<string, unknown>)[key])}`,
  );
  return `{${entries.join(',')}}`;
}

function serializeToolArgs(args: unknown): string {
  if (typeof args === 'string') {
    return args;
  }
  try {
    return JSON.stringify(args ?? {});
  } catch {
    return String(args);
  }
}

export function evaluateToolCalls(
  toolCalls: TraceToolCall[],
  policy: Pick<Policy, 'blockedTools' | 'hitlTools'>,
): ToolFirewallResult {
  if (toolCalls.length === 0) {
    return {
      blocked: false,
      hitlRequired: false,
      riskScore: 0,
      triggeredRules: [],
    };
  }

  const blockedSet = new Set(policy.blockedTools.map((name) => name.trim().toLowerCase()));
  const hitlSet = new Set(policy.hitlTools.map((name) => name.trim().toLowerCase()));

  let blocked = false;
  let hitlRequired = false;
  let riskScore = 0;
  const triggeredRules: TriggeredRule[] = [];

  for (const call of toolCalls) {
    const normalizedName = call.name.trim().toLowerCase();

    if (blockedSet.has(normalizedName)) {
      blocked = true;
      riskScore = Math.max(riskScore, 0.95);
      triggeredRules.push({
        rule: 'tool_firewall.blocked_tool',
        category: 'tool_firewall',
        severity: 'critical',
        detail: `Tool "${call.name}" is explicitly blocked by workspace policy`,
      });
    } else if (hitlSet.has(normalizedName)) {
      hitlRequired = true;
      riskScore = Math.max(riskScore, 0.7);
      triggeredRules.push({
        rule: 'tool_firewall.hitl_required',
        category: 'tool_firewall',
        severity: 'high',
        detail: `Tool "${call.name}" requires human-in-the-loop approval`,
      });
    }

    const serializedArgs = serializeToolArgs(call.arguments);

    for (const sqlCheck of SQL_INJECTION_PATTERNS) {
      if (sqlCheck.pattern.test(serializedArgs)) {
        blocked = true;
        riskScore = Math.max(riskScore, 0.95);
        triggeredRules.push({
          rule: sqlCheck.rule,
          category: 'tool_firewall',
          severity: 'critical',
          detail: `${sqlCheck.detail} (tool: "${call.name}")`,
        });
      }
    }

    for (const pathCheck of PATH_TRAVERSAL_PATTERNS) {
      if (pathCheck.pattern.test(serializedArgs)) {
        blocked = true;
        riskScore = Math.max(riskScore, 0.9);
        triggeredRules.push({
          rule: pathCheck.rule,
          category: 'tool_firewall',
          severity: 'high',
          detail: `${pathCheck.detail} (tool: "${call.name}")`,
        });
      }
    }
  }

  return {
    blocked,
    hitlRequired,
    riskScore: Number(riskScore.toFixed(2)),
    triggeredRules,
  };
}

function getToolFingerprint(call: TraceToolCall): string {
  let parsedArgs: unknown = call.arguments;
  if (typeof call.arguments === 'string') {
    try {
      parsedArgs = JSON.parse(call.arguments);
    } catch {
      parsedArgs = call.arguments.trim();
    }
  }

  return `${call.name.trim().toLowerCase()}::${canonicalStringify(parsedArgs)}`;
}

export async function detectInfiniteToolLoop(
  input: LoopDetectionInput,
): Promise<LoopDetectionResult> {
  if (
    !input.sessionId ||
    input.toolCalls.length === 0 ||
    input.loopDetectionLimit <= 0
  ) {
    return {
      loopDetected: false,
      maxRepeatCount: 0,
      riskScore: 0,
      triggeredRules: [],
    };
  }

  const recentTraces = await db
    .select({
      toolCalls: traces.toolCalls,
    })
    .from(traces)
    .where(
      and(
        eq(traces.workspaceId, input.workspaceId),
        eq(traces.sessionId, input.sessionId),
      ),
    )
    .orderBy(desc(traces.createdAt))
    .limit(25);

  const historicalCounts = new Map<string, number>();

  for (const trace of recentTraces) {
    if (!Array.isArray(trace.toolCalls)) {
      continue;
    }

    for (const historicalCall of trace.toolCalls) {
      const fingerprint = getToolFingerprint(historicalCall);
      historicalCounts.set(fingerprint, (historicalCounts.get(fingerprint) ?? 0) + 1);
    }
  }

  const currentCounts = new Map<string, { name: string; count: number }>();
  for (const call of input.toolCalls) {
    const fingerprint = getToolFingerprint(call);
    const existing = currentCounts.get(fingerprint);
    if (existing) {
      existing.count += 1;
    } else {
      currentCounts.set(fingerprint, { name: call.name, count: 1 });
    }
  }

  let loopDetected = false;
  let maxRepeatCount = 0;
  const triggeredRules: TriggeredRule[] = [];

  for (const [fingerprint, current] of currentCounts.entries()) {
    const totalCount = (historicalCounts.get(fingerprint) ?? 0) + current.count;
    if (totalCount > maxRepeatCount) {
      maxRepeatCount = totalCount;
    }

    if (totalCount > input.loopDetectionLimit) {
      loopDetected = true;
      triggeredRules.push({
        rule: 'loop_detection.repeated_tool_call',
        category: 'loop_detection',
        severity: 'high',
        detail: `Tool "${current.name}" called ${totalCount} times with identical arguments in session "${input.sessionId}" (limit: ${input.loopDetectionLimit})`,
      });
    }
  }

  return {
    loopDetected,
    maxRepeatCount,
    riskScore: loopDetected ? 0.85 : 0,
    triggeredRules,
  };
}
