import { ModelPricing } from '../../types.js';

// Anthropic pricing as of current knowledge (prices per million tokens in USD)
export const ANTHROPIC_PRICING: Record<string, ModelPricing> = {
  'claude-opus-4-1': {
    inputTokensPerMillion: 15.00,
    outputTokensPerMillion: 75.00
  },
  'claude-sonnet-4-0': {
    inputTokensPerMillion: 3.00,
    outputTokensPerMillion: 15.00
  },
  'claude-3-5-haiku-latest': {
    inputTokensPerMillion: 0.80,
    outputTokensPerMillion: 4.00
  },
};

export function getAnthropicPricing(model: string): ModelPricing {
  const pricing = ANTHROPIC_PRICING[model];
  if (pricing) {
    return pricing;
  } else {
    throw new Error(`No Anthropic pricing found for model: ${model}`);
  }
}