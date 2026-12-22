import { env } from '../../config/env';
import type { Trace } from '../../db/schema';
import { advisorReportOutputSchema, type AdvisorReportDraft } from './advisor.schema';

export type AdvisorLlmProvider = 'neon_ai_gateway' | 'openai' | 'gemini';

export interface LlmAdvisorResult {
  provider: AdvisorLlmProvider;
  draft: AdvisorReportDraft;
}

function buildAdvisorPrompt(trace: Trace): string {
  const truncatedRawInput = JSON.stringify(trace.rawInput ?? {}).slice(0, 3000);
  const payload = {
    model: trace.model,
    verdict: trace.verdict,
    riskScore: trace.riskScore,
    promptTokens: trace.promptTokens,
    completionTokens: trace.completionTokens,
    costUsd: trace.costUsd,
    latencyMs: trace.latencyMs,
    triggeredRules: trace.triggeredRules,
    toolCalls: trace.toolCalls,
    rawInputPreview: truncatedRawInput,
  };

  return [
    'You are a Principal AI Security & FinOps Engineer analyzing an LLM gateway trace.',
    'Return ONLY a valid JSON object matching this exact schema:',
    '{',
    '  "issueSummary": "concise 1-2 sentence summary",',
    '  "rootCause": "specific technical root cause referencing this trace",',
    '  "severity": "low" | "medium" | "high" | "critical",',
    '  "recommendedApproaches": [',
    '    { "title": "string", "description": "string", "tradeOffs": "string" }',
    '  ] (2 to 3 concrete engineering fixes),',
    '  "codeFix": "Before/After TypeScript or system prompt snippet",',
    '  "estimatedSavings": "concrete cost, latency, or risk reduction estimate"',
    '}',
    '',
    'Trace telemetry:',
    JSON.stringify(payload, null, 2),
  ].join('\n');
}

async function callNeonAiGatewayAdvisor(
  baseUrl: string,
  token: string,
  prompt: string,
): Promise<AdvisorReportDraft | null> {
  const modelsRes = await fetch(`${baseUrl.replace(/\/+$/, '')}/v1/models`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!modelsRes.ok) {
    return null;
  }

  const modelsJson = (await modelsRes.json()) as {
    data?: Array<{ id?: string; enabled?: boolean; features?: { chat?: boolean } }>;
  };

  const enabledModel = modelsJson.data?.find((m) => m.enabled && m.id);
  if (!enabledModel?.id) {
    return null;
  }

  const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      model: enabledModel.id,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: 'You output strictly valid JSON for AI security and FinOps incident analysis.',
        },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!response.ok) {
    return null;
  }

  const json = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content;
  if (!content) {
    return null;
  }

  const parsed = advisorReportOutputSchema.safeParse(JSON.parse(content));
  return parsed.success ? parsed.data : null;
}

async function callOpenAiAdvisor(
  apiKey: string,
  prompt: string,
): Promise<AdvisorReportDraft | null> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: 'You output strictly valid JSON for AI security and FinOps incident analysis.',
        },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!response.ok) {
    return null;
  }

  const json = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content;
  if (!content) {
    return null;
  }

  const parsed = advisorReportOutputSchema.safeParse(JSON.parse(content));
  return parsed.success ? parsed.data : null;
}

async function callGeminiAdvisor(
  apiKey: string,
  prompt: string,
): Promise<AdvisorReportDraft | null> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    return null;
  }

  const json = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    return null;
  }

  const parsed = advisorReportOutputSchema.safeParse(JSON.parse(text));
  return parsed.success ? parsed.data : null;
}

export async function generateLlmAdvisorReport(
  trace: Trace,
): Promise<LlmAdvisorResult | null> {
  const prompt = buildAdvisorPrompt(trace);

  if (env.NEON_AI_GATEWAY_BASE_URL && env.NEON_AI_GATEWAY_TOKEN) {
    try {
      const draft = await callNeonAiGatewayAdvisor(
        env.NEON_AI_GATEWAY_BASE_URL,
        env.NEON_AI_GATEWAY_TOKEN,
        prompt,
      );
      if (draft) {
        return { provider: 'neon_ai_gateway', draft };
      }
    } catch {
      // Fall through to direct provider keys or deterministic rule-based engine
    }
  }

  if (env.OPENAI_API_KEY) {
    try {
      const draft = await callOpenAiAdvisor(env.OPENAI_API_KEY, prompt);
      if (draft) {
        return { provider: 'openai', draft };
      }
    } catch {
      // Fall through to Gemini or rule-based engine
    }
  }

  if (env.GEMINI_API_KEY) {
    try {
      const draft = await callGeminiAdvisor(env.GEMINI_API_KEY, prompt);
      if (draft) {
        return { provider: 'gemini', draft };
      }
    } catch {
      // Fall through to rule-based engine
    }
  }

  return null;
}
