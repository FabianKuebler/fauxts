import { ModelPricing } from '../../types.js';

// Grok pricing per million tokens in USD (based on xAI pricing)
export const GROK_PRICING: Record<string, ModelPricing> = {
  'grok-code-fast-1': {
    inputTokensPerMillion: 0.2,
    outputTokensPerMillion: 1.5
  },
};

export function getGrokPricing(model: string): ModelPricing {
  const pricing = GROK_PRICING[model];
  if (pricing) {
    return pricing;
  } else {
    throw new Error(`No Grok pricing found for model: ${model}`);
  }
}