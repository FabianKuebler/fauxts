export type ModelType = 'fast' | 'balanced' | 'intelligent';
export type ReasoningLevel = 'none' | 'low' | 'medium' | 'high';
export type VerbosityLevel = 'none' | 'low' | 'medium' | 'high';

export interface RetryConfig {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  backoffFactor: number;
}

// Standard message format
export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

// Simplified message parameters interface
export interface MessageParams {
  type: ModelType;
  reasoning?: ReasoningLevel;
  verbosity?: VerbosityLevel;
  messages: Message[];
  pipe?: StreamPipe;
}

// Enhanced response format with thinking and detailed usage
export interface LLMResponse {
  content: string;
  thinking?: string;
  usage: {
    input_tokens: number;
    output_tokens: number;
    reasoning_tokens?: number;
    total_tokens: number;
  };
  model: string;
}

export interface PipeEvent {
  type: 'stage' | 'llm-chunk' | 'thinking-chunk' | 'typescript' | 'workflow' | 'error';
  stage?: string;
  status?: 'start' | 'complete' | 'error' | 'skipped';
  data?: any;
}

export interface StreamPipe {
  write(event: PipeEvent): void;
}

export interface ProviderConfig {
  apiKey: string;
  retryConfig?: Partial<RetryConfig>;
}
