import {
  ModelType,
  ReasoningLevel,
  RetryConfig,
  MessageParams,
  LLMResponse,
  ProviderConfig
} from '../../types.js';

export abstract class LLMProvider {
  protected retryConfig: RetryConfig;

  constructor(protected config: ProviderConfig) {
    this.retryConfig = {
      maxAttempts: 5,
      baseDelayMs: 1000,
      maxDelayMs: 60000,
      backoffFactor: 2,
      ...config.retryConfig
    };
  }

  // Abstract methods that each provider must implement
  abstract createMessage(params: MessageParams): Promise<LLMResponse>;
  abstract getModelMapping(): Record<ModelType, string>;
  abstract isRateLimitError(error: any): boolean;

  // Common utility methods
  protected calculateBackoffDelay(attempt: number): number {
    const exponentialDelay = this.retryConfig.baseDelayMs * Math.pow(this.retryConfig.backoffFactor, attempt - 1);
    const cappedDelay = Math.min(exponentialDelay, this.retryConfig.maxDelayMs);
    // Add jitter (0-25% of the delay) to prevent thundering herd
    const jitter = cappedDelay * Math.random() * 0.25;
    return Math.floor(cappedDelay + jitter);
  }

  protected sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  protected resolveModel(params: MessageParams): string {
    const modelMapping = this.getModelMapping();
    return modelMapping[params.type];
  }

  // Helper method to extract thinking/reasoning from provider response
  protected abstract extractThinking(response: any): string | undefined;

  // Common retry logic that can be used by implementations
  protected async executeWithRetry<T>(
    operation: () => Promise<T>,
    isRetryableError: (error: any) => boolean
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.retryConfig.maxAttempts; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error as Error;

        if (isRetryableError(error)) {
          if (attempt < this.retryConfig.maxAttempts) {
            const delay = this.calculateBackoffDelay(attempt);
            console.warn(`[OPENAI] Rate limited on attempt ${attempt}/${this.retryConfig.maxAttempts}. Retrying in ${delay}ms...`);
            await this.sleep(delay);
            continue;
          } else {
            console.error(`[OPENAI] Rate limited after ${this.retryConfig.maxAttempts} attempts. Giving up.`);
          }
        }

        // For non-retryable errors, throw immediately
        throw error;
      }
    }

    throw lastError || new Error('Failed to execute operation after retries');
  }

  updateRetryConfig(config: Partial<RetryConfig>): void {
    this.retryConfig = { ...this.retryConfig, ...config };
  }

  getRetryConfig(): RetryConfig {
    return { ...this.retryConfig };
  }
}
