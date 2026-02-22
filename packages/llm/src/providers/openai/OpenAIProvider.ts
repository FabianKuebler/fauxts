import OpenAI from 'openai';
import { LLMProvider } from '../base/LLMProvider.js';
import {
  ModelType,
  MessageParams,
  LLMResponse,
  ProviderConfig
} from '../../types.js';

const OPENAI_MODEL_MAPPING: Record<ModelType, string> = {
  'fast': 'gpt-5.2',
  'balanced': 'gpt-5.2',
  'intelligent': 'gpt-5.2'
};

export class OpenAIProvider extends LLMProvider {
  private openai: OpenAI;

  constructor(config: ProviderConfig) {
    super(config);
    this.openai = new OpenAI({ apiKey: config.apiKey });
  }

  getModelMapping(): Record<ModelType, string> {
    return OPENAI_MODEL_MAPPING;
  }

  extractThinking(_response: any): string | undefined {
    return undefined;
  }

  isRateLimitError(error: any): boolean {
    if (error?.status === 429) {
      return true;
    }
    if (error?.constructor?.name === 'RateLimitError') {
      return true;
    }
    return false;
  }

  async createMessage(params: MessageParams): Promise<LLMResponse> {
    const startTime = Date.now();
    const model = this.resolveModel(params);

    // Separate system/developer message from conversation messages
    const systemMessage = params.messages.find(m => m.role === 'system');
    const inputMessages = params.messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

    // Build reasoning config — only include if reasoning is requested and not 'none'
    const reasoning: OpenAI.Shared.Reasoning | undefined =
      params.reasoning && params.reasoning !== 'none'
        ? { effort: params.reasoning, summary: 'detailed' }
        : undefined;

    // Build text config — only include verbosity if not 'none'
    const verbosity = params.verbosity && params.verbosity !== 'none' ? params.verbosity : 'low';
    const text = { verbosity } as { verbosity: 'low' | 'medium' | 'high' };

    const runner = await this.executeWithRetry(
      async () => {
        return this.openai.responses.stream({
          model,
          instructions: systemMessage?.content ?? null,
          input: inputMessages,
          reasoning,
          text,
        });
      },
      (error) => this.isRateLimitError(error)
    );

    // Accumulate content, thinking, and usage from streamed events
    let content = '';
    let thinking = '';
    let inputTokens = 0;
    let outputTokens = 0;
    let reasoningTokens = 0;
    let streamModel = model;

    for await (const event of runner) {
      switch (event.type) {
        case 'response.output_text.delta':
          content += event.delta;
          if (params.pipe) {
            params.pipe.write({ type: 'llm-chunk', data: event.delta });
          }
          break;

        case 'response.reasoning_summary_text.delta':
          thinking += event.delta;
          if (params.pipe) {
            params.pipe.write({ type: 'thinking-chunk', data: event.delta });
          }
          break;

        case 'response.completed': {
          const resp = event.response;
          streamModel = resp.model ?? model;
          if (resp.usage) {
            inputTokens = resp.usage.input_tokens ?? 0;
            outputTokens = resp.usage.output_tokens ?? 0;
            reasoningTokens = resp.usage.output_tokens_details?.reasoning_tokens ?? 0;
          }
          break;
        }
      }
    }

    const duration = Date.now() - startTime;
    console.log(`[OPENAI] ${streamModel} | ${inputTokens} in / ${outputTokens} out (${reasoningTokens} reasoning) | ${(duration / 1000).toFixed(2)}s`);

    return {
      content,
      thinking: thinking || undefined,
      usage: {
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        reasoning_tokens: reasoningTokens,
        total_tokens: inputTokens + outputTokens,
      },
      model: streamModel
    };
  }
}
