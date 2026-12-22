export interface ModelPricing {
  /** USD per 1,000,000 input/prompt tokens */
  inputPer1M: number;
  /** USD per 1,000,000 output/completion tokens */
  outputPer1M: number;
}

export const MODEL_PRICING: Readonly<Record<string, ModelPricing>> = Object.freeze({
  'gpt-4o': {
    inputPer1M: 2.5,
    outputPer1M: 10.0,
  },
  'gpt-4o-mini': {
    inputPer1M: 0.15,
    outputPer1M: 0.6,
  },
  'claude-3-5-sonnet': {
    inputPer1M: 3.0,
    outputPer1M: 15.0,
  },
  'claude-3-7-sonnet': {
    inputPer1M: 3.0,
    outputPer1M: 15.0,
  },
  'claude-sonnet-4': {
    inputPer1M: 3.0,
    outputPer1M: 15.0,
  },
  'gemini-2.5-pro': {
    inputPer1M: 1.25,
    outputPer1M: 10.0,
  },
  'gemini-2.5-flash': {
    inputPer1M: 0.15,
    outputPer1M: 0.6,
  },
  'gemini-2.0-flash': {
    inputPer1M: 0.1,
    outputPer1M: 0.4,
  },
  'deepseek-chat': {
    inputPer1M: 0.27,
    outputPer1M: 1.1,
  },
  'deepseek-reasoner': {
    inputPer1M: 0.55,
    outputPer1M: 2.19,
  },
  'llama-3.3-70b': {
    inputPer1M: 0.59,
    outputPer1M: 0.79,
  },
});

const DEFAULT_FALLBACK_PRICING: ModelPricing = {
  inputPer1M: 1.0,
  outputPer1M: 3.0,
};

// Sort keys longest-first so 'gpt-4o-mini' matches before 'gpt-4o'
const PRICING_KEYS_BY_LENGTH = Object.keys(MODEL_PRICING).sort(
  (a, b) => b.length - a.length,
);

export function getModelPricing(model: string): ModelPricing {
  const normalized = model.trim().toLowerCase();

  const exact = MODEL_PRICING[normalized];
  if (exact) {
    return exact;
  }

  for (const key of PRICING_KEYS_BY_LENGTH) {
    if (normalized.startsWith(key) || normalized.includes(key)) {
      return MODEL_PRICING[key] ?? DEFAULT_FALLBACK_PRICING;
    }
  }

  return DEFAULT_FALLBACK_PRICING;
}

export function calculateCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number,
): number {
  const pricing = getModelPricing(model);
  const safePrompt = Math.max(0, promptTokens);
  const safeCompletion = Math.max(0, completionTokens);

  const cost =
    (safePrompt / 1_000_000) * pricing.inputPer1M +
    (safeCompletion / 1_000_000) * pricing.outputPer1M;

  return Number(cost.toFixed(6));
}
