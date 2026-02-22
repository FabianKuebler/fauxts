import { OpenAIProvider } from './providers/openai/OpenAIProvider.js';
import { LLMProvider } from './providers/base/LLMProvider.js';
import {
  MessageParams,
  LLMResponse,
  ProviderConfig,
  ReasoningLevel,
  RetryConfig
} from './types.js';

export class LLMManager {
  private static instance: LLMManager | null = null;
  private provider: LLMProvider | null = null;
  private initialized: boolean = false;

  private constructor() {
    // Private constructor for singleton
  }

  static getInstance(): LLMManager {
    if (!LLMManager.instance) {
      LLMManager.instance = new LLMManager();
    }
    return LLMManager.instance;
  }

  static resetInstance(): void {
    LLMManager.instance = null;
  }

  initialize(config: { apiKey: string }, retryConfig?: Partial<RetryConfig>): void {
    if (this.initialized) {
      throw new Error('LLM Manager is already initialized. Use resetInstance() first if you need to reinitialize.');
    }

    if (!config.apiKey) {
      throw new Error('OpenAI API key is required. Set OPENAI_API_KEY in your .env file.');
    }

    const providerConfig: ProviderConfig = {
      apiKey: config.apiKey,
      retryConfig
    };

    this.provider = new OpenAIProvider(providerConfig);
    this.initialized = true;
  }

  private ensureInitialized(): void {
    if (!this.initialized || !this.provider) {
      throw new Error('LLM Manager is not initialized. Call llm.initialize() first.');
    }
  }

  async createMessage(params: MessageParams): Promise<LLMResponse> {
    this.ensureInitialized();
    return this.provider!.createMessage(params);
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  // Convenience methods for semantic model types
  async fast(messages: Array<{role: 'user' | 'assistant' | 'system', content: string}>, reasoning?: ReasoningLevel): Promise<LLMResponse> {
    return this.createMessage({
      type: 'fast',
      messages,
      reasoning
    });
  }

  async balanced(messages: Array<{role: 'user' | 'assistant' | 'system', content: string}>, reasoning?: ReasoningLevel): Promise<LLMResponse> {
    return this.createMessage({
      type: 'balanced',
      messages,
      reasoning
    });
  }

  async intelligent(messages: Array<{role: 'user' | 'assistant' | 'system', content: string}>, reasoning?: ReasoningLevel): Promise<LLMResponse> {
    return this.createMessage({
      type: 'intelligent',
      messages,
      reasoning
    });
  }
}
