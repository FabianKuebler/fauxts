import { configManager } from '@fauxts/core';

export interface AppConfig {
  llmDefaultProvider: 'anthropic' | 'openai' | 'grok';
  llmProviders: {
    anthropic?: { apiKey: string };
    openai?: { apiKey: string };
    grok?: { apiKey: string };
  };
  n8nUrl: string;
  n8nApiKey?: string;
}

export class ConfigService {
  private static instance: ConfigService;
  private config: AppConfig;

  private constructor() {
    this.config = this.loadConfig();
  }

  public static getInstance(): ConfigService {
    if (!ConfigService.instance) {
      ConfigService.instance = new ConfigService();
    }
    return ConfigService.instance;
  }

  public getConfig(): AppConfig {
    return this.config;
  }

  public validateRequiredConfig(): void {
    if (!this.config.llmDefaultProvider) {
      throw new Error('llm.defaultProvider is required in config.yaml');
    }
    
    const hasAnthropicKey = this.config.llmProviders.anthropic?.apiKey;
    const hasOpenAIKey = this.config.llmProviders.openai?.apiKey;
    const hasGrokKey = this.config.llmProviders.grok?.apiKey;
    
    if (!hasAnthropicKey && !hasOpenAIKey && !hasGrokKey) {
      throw new Error('At least one LLM provider must have an API key configured in config.yaml');
    }
    
    const defaultProvider = this.config.llmDefaultProvider;
    let hasDefaultProviderKey = false;
    
    if (defaultProvider === 'anthropic' && this.config.llmProviders.anthropic?.apiKey) {
      hasDefaultProviderKey = true;
    } else if (defaultProvider === 'openai' && this.config.llmProviders.openai?.apiKey) {
      hasDefaultProviderKey = true;
    } else if (defaultProvider === 'grok' && this.config.llmProviders.grok?.apiKey) {
      hasDefaultProviderKey = true;
    }
    
    if (!hasDefaultProviderKey) {
      throw new Error(`Default provider ${defaultProvider} must have an API key configured`);
    }
  }

  public validateN8nConfig(): void {
    if (!this.config.n8nUrl) {
      throw new Error('n8n.defaultUrl is required in config.yaml');
    }
  }

  private loadConfig(): AppConfig {
    const config = configManager.getConfig();
    return {
      llmDefaultProvider: config.llm.defaultProvider,
      llmProviders: {
        anthropic: config.llm.anthropic,
        openai: config.llm.openai,
        grok: config.llm.grok,
      },
      n8nUrl: config.n8n.defaultUrl,
      n8nApiKey: config.n8n.defaultApiKey,
    };
  }
}