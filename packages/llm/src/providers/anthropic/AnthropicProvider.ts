import Anthropic from '@anthropic-ai/sdk';
import { LLMProvider } from '../base/LLMProvider.js';
import { getAnthropicPricing } from './pricing.js';
import { 
  ModelType, 
  ReasoningLevel,
  MessageParams, 
  LLMResponse, 
  CostCalculation, 
  CallData,
  ProviderConfig
} from '../../types.js';

const ANTHROPIC_MODEL_MAPPING: Record<ModelType, string> = {
  'fast': 'claude-3-5-haiku-latest',
  'balanced': 'claude-sonnet-4-0',
  'intelligent': 'claude-opus-4-1'
};

// Map reasoning levels to Anthropic thinking configuration
const ANTHROPIC_REASONING_MAPPING: Record<ReasoningLevel, any> = {
  'low': {
    budget_tokens: 512,
    type: 'enabled'
  },
  'medium': {
    budget_tokens: 1024,
    type: 'enabled'
  },
  'high': {
    budget_tokens: 2048,
    type: 'enabled'
  }
};

export class AnthropicProvider extends LLMProvider {
  private anthropic: Anthropic;

  constructor(config: ProviderConfig) {
    super(config, 'anthropic');
    this.anthropic = new Anthropic({ apiKey: config.apiKey });
  }

  getModelMapping(): Record<ModelType, string> {
    return ANTHROPIC_MODEL_MAPPING;
  }

  getReasoningMapping(): Record<ReasoningLevel, any> {
    return ANTHROPIC_REASONING_MAPPING;
  }

  extractThinking(response: Anthropic.Message): string | undefined {
    // For Anthropic, thinking is in the content array at index 0 when thinking is enabled
    if (response.content && response.content.length > 1) {
      const thinkingContent = response.content[0];
      if (thinkingContent && 'thinking' in thinkingContent) {
        return thinkingContent.thinking as string;
      }
    }
    return undefined;
  }

  calculateCost(inputTokens: number, outputTokens: number, model: string): CostCalculation {
    const pricing = getAnthropicPricing(model);
    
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
    if (error instanceof Anthropic.APIError) {
      return error.status === 429;
    }
    return false;
  }

  async createMessage(params: MessageParams): Promise<LLMResponse> {
    const startTime = Date.now();
    const model = this.resolveModel(params);
    
    // Build Anthropic-specific parameters
    const anthropicParams: Anthropic.MessageCreateParams = {
      model,
      max_tokens: params.max_tokens,
      messages: []
    };

    // Add thinking/reasoning if specified
    if (params.reasoning) {
      const reasoningConfig = this.getReasoningMapping()[params.reasoning];
      (anthropicParams as any).thinking = reasoningConfig;
    }

    // Handle system messages by extracting them and using the system parameter
    const systemMessages = params.messages.filter(msg => msg.role === 'system');
    const nonSystemMessages = params.messages.filter(msg => msg.role !== 'system');
    
    if (systemMessages.length > 0) {
      anthropicParams.system = systemMessages.map(msg => msg.content).join('\n\n');
    }

    anthropicParams.messages = nonSystemMessages.map(msg => ({
      role: msg.role as 'user' | 'assistant',
      content: msg.content
    }));

    const response = await this.executeWithRetry(
      async () => {
        return await this.anthropic.messages.create(anthropicParams) as Anthropic.Message;
      },
      (error) => this.isRateLimitError(error)
    );

    const cost = this.calculateCost(
      response.usage.input_tokens,
      response.usage.output_tokens,
      model
    );

    const callData: CallData = {
      timestamp: new Date().toISOString(),
      model,
      provider: 'anthropic',
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      cost: cost.totalCost,
      duration: Date.now() - startTime,
      reasoning: params.reasoning
    };

    this.recordCall(callData);

    // Extract thinking and content
    const thinking = this.extractThinking(response);
    const content = this.extractContentFromResponse(response);

    // Return standardized response
    return {
      content,
      thinking,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        reasoning_tokens: thinking ? thinking.length / 4 : 0, // Rough estimate
        total_tokens: response.usage.input_tokens + response.usage.output_tokens,
        cost: cost.totalCost
      },
      model,
      provider: 'anthropic'
    };
  }

  private extractContentFromResponse(response: Anthropic.Message): string {
    // Handle different content types from Anthropic
    if (response.content && response.content.length > 0) {
      // If thinking is enabled, content is at index 1, otherwise at index 0
      const contentIndex = response.content.length > 1 ? 1 : 0;
      const textContent = response.content[contentIndex];
      
      if (textContent && textContent.type === 'text' && 'text' in textContent) {
        return textContent.text;
      }
    }
    return '';
  }
}