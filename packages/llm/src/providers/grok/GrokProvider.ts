import { xai } from '@ai-sdk/xai';
import { generateText } from 'ai';
import { LLMProvider } from '../base/LLMProvider.js';
import { getGrokPricing } from './pricing.js';
import { 
  ModelType, 
  ReasoningLevel,
  MessageParams, 
  LLMResponse, 
  CostCalculation, 
  CallData,
  ProviderConfig
} from '../../types.js';

const GROK_MODEL_MAPPING: Record<ModelType, string> = {
  'fast': 'grok-code-fast-1',
  'balanced': 'grok-code-fast-1',
  'intelligent': 'grok-code-fast-1'
};

// Map reasoning levels to Grok reasoning effort
const GROK_REASONING_MAPPING: Record<ReasoningLevel, 'low' | 'high'> = {
  'low': 'low',
  'medium': 'low',
  'high': 'high'
};

export class GrokProvider extends LLMProvider {
  private apiKey: string;

  constructor(config: ProviderConfig) {
    super(config, 'grok');
    this.apiKey = config.apiKey;
  }

  getModelMapping(): Record<ModelType, string> {
    return GROK_MODEL_MAPPING;
  }

  extractThinking(response: any): string | undefined {
    // The ai-sdk might expose thinking in the response object
    return response.thinking;
  }

  calculateCost(inputTokens: number, outputTokens: number, model: string): CostCalculation {
    const pricing = getGrokPricing(model);
    
    const inputCost = (inputTokens / 1_000_000) * pricing.inputTokensPerMillion;
    const outputCost = (outputTokens / 1_000_000) * pricing.outputTokensPerMillion;
    const totalCost = inputCost + outputCost;

    return {
      inputCost,
      outputCost,
      totalCost,
      inputTokens,
      outputTokens,
      model
    };
  }

  isRateLimitError(error: any): boolean {
    // Check for common rate limit indicators
    if (error?.status === 429) {
      return true;
    }
    if (error?.message?.toLowerCase().includes('rate limit')) {
      return true;
    }
    // Check for xAI specific rate limit patterns
    if (error?.name === 'APIError' && error?.status === 429) {
      return true;
    }
    return false;
  }

  async createMessage(params: MessageParams): Promise<LLMResponse> {
    const startTime = Date.now();
    const model = this.resolveModel(params);
    
    // Create the AI SDK model instance using the correct xai() pattern
    // Set environment variable for xAI SDK (fallback)
    process.env.XAI_API_KEY = this.apiKey;
    
    // Create model instance with model name - this is the correct pattern
    const grokModel = xai(model);

    // Build provider options for Grok-specific features
    const providerOptions: any = {};
    
    // Add reasoning effort if specified and supported by the model
    // Only grok-3-mini and grok-3-mini-fast models support reasoningEffort
    const supportsReasoning = model.includes('grok-3-mini');
    if (params.reasoning && supportsReasoning) {
      providerOptions.xai = {
        reasoningEffort: GROK_REASONING_MAPPING[params.reasoning]
      };
    }

    const response = await this.executeWithRetry(
      async () => {
        return await generateText({
          model: grokModel,
          messages: params.messages,
          maxTokens: params.max_tokens,
          providerOptions
        });
      },
      (error) => this.isRateLimitError(error)
    );

    // Extract token usage from response
    const inputTokens = response.usage?.promptTokens || 0;
    const outputTokens = response.usage?.completionTokens || 0;
    const totalTokens = response.usage?.totalTokens || (inputTokens + outputTokens);

    const cost = this.calculateCost(inputTokens, outputTokens, model);

    const callData: CallData = {
      timestamp: new Date().toISOString(),
      model,
      provider: 'grok',
      inputTokens,
      outputTokens,
      cost: cost.totalCost,
      duration: Date.now() - startTime,
      reasoning: params.reasoning
    };

    this.recordCall(callData);

    // Extract thinking if available
    const thinking = this.extractThinking(response);

    // Return standardized response
    return {
      content: response.text || '',
      thinking,
      usage: {
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        reasoning_tokens: thinking ? Math.floor(thinking.length / 4) : 0,
        total_tokens: totalTokens,
        cost: cost.totalCost
      },
      model: response.finishReason ? model : model, // Use the resolved model name
      provider: 'grok'
    };
  }
}