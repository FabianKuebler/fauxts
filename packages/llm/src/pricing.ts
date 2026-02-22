import { ModelPricing, ProviderType } from './types.js';
import { getAnthropicPricing, ANTHROPIC_PRICING } from './providers/anthropic/pricing.js';
import { getOpenAIPricing, OPENAI_PRICING } from './providers/openai/pricing.js';

// Unified pricing system for all providers
export const PROVIDER_PRICING: Record<ProviderType, Record<string, ModelPricing>> = {
  anthropic: ANTHROPIC_PRICING,
  openai: OPENAI_PRICING
};

export function getPricingForModel(model: string, provider: ProviderType): ModelPricing {
  switch (provider) {
    case 'anthropic':
      return getAnthropicPricing(model);
    case 'openai':
      return getOpenAIPricing(model);
    default:
      throw new Error(`Unknown provider: ${provider}`);
  }
}

// Legacy function for backward compatibility (defaults to Anthropic)
export function getLegacyPricingForModel(model: string): ModelPricing {
  return getAnthropicPricing(model);
}