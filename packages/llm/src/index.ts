import { LLMManager } from './LLMManager.js';
import type { ReasoningLevel, RetryConfig } from './types.js';

// Export only runtime interfaces/classes, not type aliases
export type {
  ModelType,
  MessageParams,
  LLMResponse,
  RetryConfig,
  ReasoningLevel,
  VerbosityLevel,
  StreamPipe,
  PipeEvent
} from './types.js';

export { LLMManager } from './LLMManager.js';
export { OpenAIProvider } from './providers/openai/index.js';
export { LLMProvider } from './providers/base/index.js';

// Create the global LLM manager instance
const llmManager = LLMManager.getInstance();

// Export the main interface that requires initialization
export const llm = {
  // Initialize with OpenAI API key
  initialize(config: { apiKey: string }, retryConfig?: Partial<RetryConfig>) {
    llmManager.initialize(config, retryConfig);
  },

  // Core message creation
  createMessage(params: any) {
    return llmManager.createMessage(params);
  },

  // Convenience methods for semantic models
  fast(messages: any, maxTokens?: number, reasoning?: ReasoningLevel) {
    return llmManager.fast(messages, maxTokens, reasoning);
  },

  balanced(messages: any, maxTokens?: number, reasoning?: ReasoningLevel) {
    return llmManager.balanced(messages, maxTokens, reasoning);
  },

  intelligent(messages: any, maxTokens?: number, reasoning?: ReasoningLevel) {
    return llmManager.intelligent(messages, maxTokens, reasoning);
  },

  isInitialized() {
    return llmManager.isInitialized();
  }
};
