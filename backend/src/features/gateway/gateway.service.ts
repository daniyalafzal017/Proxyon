import { eq } from 'drizzle-orm';
import { db } from '../../config/db';
import { env } from '../../config/env';
import { calculateCostUsd } from '../../config/pricing';
import {
  traces,
  workspaces,
  type Policy,
  type TraceToolCall,
  type TraceVerdict,
  type TriggeredRule,
} from '../../db/schema';
import { AppError } from '../../shared/errors/app-error';
import { verifyApiKey } from '../../shared/utils/crypto';
import {
  detectInfiniteToolLoop,
  evaluateInputGuardrails,
  evaluateToolCalls,
} from '../guardrails/guardrails.service';
import type { ChatCompletionRequest } from './gateway.schema';

export interface GatewayExecutionParams {
  gatewayId: string;
  rawInput: ChatCompletionRequest;
  upstreamApiKey?: string;
  aegisApiKey?: string;
  sessionIdHeader?: string;
}

export interface GatewayExecutionResult {
  statusCode: number;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

const DEFAULT_POLICY_FALLBACK: Pick<
  Policy,
  | 'piiRedactionEnabled'
  | 'blockPromptInjection'
  | 'loopDetectionLimit'
  | 'maxTokensPerRequest'
  | 'blockedTools'
  | 'hitlTools'
> = {
  piiRedactionEnabled: true,
  blockPromptInjection: true,
  loopDetectionLimit: 5,
  maxTokensPerRequest: 4096,
  blockedTools: [],
  hitlTools: [],
};

function estimateTokenCount(value: unknown): number {
  const text = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  return Math.max(1, Math.ceil(text.length / 4));
}

function extractToolCallsFromResponse(output: Record<string, unknown>): TraceToolCall[] {
  const choices = output.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    return [];
  }

  const extracted: TraceToolCall[] = [];

  for (const choice of choices) {
    if (!choice || typeof choice !== 'object') {
      continue;
    }

    const message = (choice as Record<string, unknown>).message;
    if (!message || typeof message !== 'object') {
      continue;
    }

    const rawToolCalls = (message as Record<string, unknown>).tool_calls;
    if (!Array.isArray(rawToolCalls)) {
      continue;
    }

    for (const rawCall of rawToolCalls) {
      if (!rawCall || typeof rawCall !== 'object') {
        continue;
      }

      const callRecord = rawCall as Record<string, unknown>;
      const fn = callRecord.function;

      if (fn && typeof fn === 'object') {
        const fnRecord = fn as Record<string, unknown>;
        const name = typeof fnRecord.name === 'string' ? fnRecord.name : 'unknown_tool';
        let parsedArgs: unknown = fnRecord.arguments ?? {};
        if (typeof parsedArgs === 'string') {
          try {
            parsedArgs = JSON.parse(parsedArgs);
          } catch {
            // Keep raw string when arguments are not valid JSON
          }
        }

        extracted.push({
          id: typeof callRecord.id === 'string' ? callRecord.id : undefined,
          name,
          arguments: parsedArgs,
        });
      }
    }
  }

  return extracted;
}

function extractUsageTokens(
  output: Record<string, unknown>,
  sanitizedInput: ChatCompletionRequest,
): { promptTokens: number; completionTokens: number } {
  const usage = output.usage;
  if (usage && typeof usage === 'object') {
    const usageRecord = usage as Record<string, unknown>;
    const promptTokens =
      typeof usageRecord.prompt_tokens === 'number'
        ? usageRecord.prompt_tokens
        : estimateTokenCount(sanitizedInput.messages);
    const completionTokens =
      typeof usageRecord.completion_tokens === 'number'
        ? usageRecord.completion_tokens
        : estimateTokenCount(output.choices ?? output);

    return { promptTokens, completionTokens };
  }

  return {
    promptTokens: estimateTokenCount(sanitizedInput.messages),
    completionTokens: estimateTokenCount(output.choices ?? output),
  };
}

function resolveUpstreamTarget(
  workspaceUpstreamBaseUrl: string,
  headerUpstreamApiKey?: string,
): { baseUrl: string; apiKey: string } {
  if (headerUpstreamApiKey) {
    return {
      baseUrl: workspaceUpstreamBaseUrl,
      apiKey: headerUpstreamApiKey,
    };
  }

  if (env.OPENAI_API_KEY) {
    return {
      baseUrl: workspaceUpstreamBaseUrl,
      apiKey: env.OPENAI_API_KEY,
    };
  }

  if (env.NEON_AI_GATEWAY_BASE_URL && env.NEON_AI_GATEWAY_TOKEN) {
    return {
      baseUrl: `${env.NEON_AI_GATEWAY_BASE_URL.replace(/\/+$/, '')}/v1`,
      apiKey: env.NEON_AI_GATEWAY_TOKEN,
    };
  }

  throw AppError.badRequest(
    'No upstream LLM API key provided. Pass your provider key in the x-upstream-api-key header or configure OPENAI_API_KEY / Neon AI Gateway credits.',
  );
}

async function forwardToUpstream(
  upstreamBaseUrl: string,
  upstreamApiKey: string,
  sanitizedInput: ChatCompletionRequest,
): Promise<Record<string, unknown>> {
  const url = `${upstreamBaseUrl.replace(/\/+$/, '')}/chat/completions`;
  const { session_id: _ignoredSessionId, ...forwardPayload } = sanitizedInput;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${upstreamApiKey}`,
    },
    body: JSON.stringify(forwardPayload),
  });

  const text = await response.text();
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text };
  }

  if (!response.ok) {
    throw new AppError(
      response.status >= 400 && response.status < 600 ? response.status : 502,
      'UPSTREAM_PROVIDER_ERROR',
      `Upstream LLM provider returned HTTP ${response.status}`,
      parsed,
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AppError(502, 'UPSTREAM_INVALID_RESPONSE', 'Upstream returned non-object JSON');
  }

  return parsed as Record<string, unknown>;
}

export async function processChatCompletion(
  params: GatewayExecutionParams,
): Promise<GatewayExecutionResult> {
  const startedAt = Date.now();

  const workspace = await db.query.workspaces.findFirst({
    where: eq(workspaces.gatewayId, params.gatewayId),
    with: {
      policy: true,
    },
  });

  if (!workspace) {
    throw AppError.notFound(`Gateway "${params.gatewayId}" not found`);
  }

  if (params.aegisApiKey && !verifyApiKey(params.aegisApiKey, workspace.apiKeyHash)) {
    throw AppError.unauthorized('Invalid AegisTrace workspace API key');
  }

  const policy = workspace.policy ?? DEFAULT_POLICY_FALLBACK;
  const sessionId =
    params.sessionIdHeader?.trim() ||
    params.rawInput.session_id?.trim() ||
    params.rawInput.user?.trim() ||
    null;

  // 1. Input guardrails (prompt injection scoring + PII/secret redaction)
  const inputGuardrails = evaluateInputGuardrails(params.rawInput, policy);
  const triggeredRules: TriggeredRule[] = [...inputGuardrails.triggeredRules];
  const sanitizedInput: ChatCompletionRequest = { ...inputGuardrails.sanitizedInput };

  if (
    typeof sanitizedInput.max_tokens === 'number' &&
    sanitizedInput.max_tokens > policy.maxTokensPerRequest
  ) {
    triggeredRules.push({
      rule: 'policy.max_tokens_capped',
      category: 'policy',
      severity: 'low',
      detail: `Capped max_tokens from ${sanitizedInput.max_tokens} to policy limit ${policy.maxTokensPerRequest}`,
    });
    sanitizedInput.max_tokens = policy.maxTokensPerRequest;
  }

  // Block immediately if prompt injection exceeds threshold
  if (inputGuardrails.shouldBlock) {
    const latencyMs = Date.now() - startedAt;
    const estimatedPromptTokens = estimateTokenCount(params.rawInput.messages);

    const [savedTrace] = await db
      .insert(traces)
      .values({
        workspaceId: workspace.id,
        sessionId,
        model: params.rawInput.model,
        rawInput: params.rawInput as Record<string, unknown>,
        sanitizedInput: sanitizedInput as Record<string, unknown>,
        output: null,
        toolCalls: [],
        promptTokens: estimatedPromptTokens,
        completionTokens: 0,
        costUsd: '0.000000',
        latencyMs,
        riskScore: inputGuardrails.riskScore.toFixed(2),
        verdict: 'block',
        triggeredRules,
      })
      .returning({ id: traces.id });

    const traceId = savedTrace?.id ?? '';

    return {
      statusCode: 403,
      headers: {
        'X-AegisTrace-Trace-Id': traceId,
        'X-AegisTrace-Verdict': 'block',
        'X-AegisTrace-Risk-Score': inputGuardrails.riskScore.toFixed(2),
        'X-AegisTrace-Cost-Usd': '0.000000',
      },
      body: {
        error: {
          code: 'GUARDRAIL_BLOCKED',
          message: 'Request blocked by AegisTrace prompt injection guardrail',
          traceId,
          verdict: 'block',
          riskScore: inputGuardrails.riskScore,
          triggeredRules,
        },
      },
    };
  }

  // 2. Forward sanitized request to live upstream LLM provider
  const upstream = resolveUpstreamTarget(workspace.upstreamBaseUrl, params.upstreamApiKey);
  const llmResponse = await forwardToUpstream(
    upstream.baseUrl,
    upstream.apiKey,
    sanitizedInput,
  );

  // 3. Output & tool-call guardrails
  const extractedToolCalls = extractToolCallsFromResponse(llmResponse);
  const toolFirewall = evaluateToolCalls(extractedToolCalls, policy);
  triggeredRules.push(...toolFirewall.triggeredRules);

  const loopResult = await detectInfiniteToolLoop({
    workspaceId: workspace.id,
    sessionId,
    toolCalls: extractedToolCalls,
    loopDetectionLimit: policy.loopDetectionLimit,
  });
  triggeredRules.push(...loopResult.triggeredRules);

  // 4. Final risk score, verdict, usage, cost, and persistence
  const finalRiskScore = Number(
    Math.max(
      inputGuardrails.riskScore,
      toolFirewall.riskScore,
      loopResult.riskScore,
    ).toFixed(2),
  );

  let verdict: TraceVerdict = 'allow';
  if (toolFirewall.blocked || loopResult.loopDetected) {
    verdict = 'block';
  } else if (toolFirewall.hitlRequired) {
    verdict = 'hitl_pending';
  } else if (inputGuardrails.redactedCount > 0) {
    verdict = 'redacted';
  }

  const { promptTokens, completionTokens } = extractUsageTokens(
    llmResponse,
    sanitizedInput,
  );
  const costUsd = calculateCostUsd(params.rawInput.model, promptTokens, completionTokens);
  const latencyMs = Date.now() - startedAt;

  const [savedTrace] = await db
    .insert(traces)
    .values({
      workspaceId: workspace.id,
      sessionId,
      model: params.rawInput.model,
      rawInput: params.rawInput as Record<string, unknown>,
      sanitizedInput: sanitizedInput as Record<string, unknown>,
      output: llmResponse,
      toolCalls: extractedToolCalls,
      promptTokens,
      completionTokens,
      costUsd: costUsd.toFixed(6),
      latencyMs,
      riskScore: finalRiskScore.toFixed(2),
      verdict,
      triggeredRules,
    })
    .returning({ id: traces.id });

  const traceId = savedTrace?.id ?? '';
  const responseHeaders: Record<string, string> = {
    'X-AegisTrace-Trace-Id': traceId,
    'X-AegisTrace-Verdict': verdict,
    'X-AegisTrace-Risk-Score': finalRiskScore.toFixed(2),
    'X-AegisTrace-Cost-Usd': costUsd.toFixed(6),
  };

  if (verdict === 'block') {
    return {
      statusCode: 403,
      headers: responseHeaders,
      body: {
        error: {
          code: 'GUARDRAIL_BLOCKED',
          message: 'Response blocked by AegisTrace tool firewall or loop detection',
          traceId,
          verdict,
          riskScore: finalRiskScore,
          triggeredRules,
        },
      },
    };
  }

  if (verdict === 'hitl_pending') {
    return {
      statusCode: 202,
      headers: responseHeaders,
      body: {
        status: 'hitl_pending',
        message: 'Tool call requires human-in-the-loop approval before execution',
        traceId,
        verdict,
        riskScore: finalRiskScore,
        triggeredRules,
        toolCalls: extractedToolCalls,
      },
    };
  }

  return {
    statusCode: 200,
    headers: responseHeaders,
    body: llmResponse,
  };
}
