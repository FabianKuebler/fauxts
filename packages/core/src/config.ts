export interface Config {
  openaiApiKey: string;
  n8nUrl: string;
  n8nApiKey: string;
}

class ConfigManager {
  private static instance: ConfigManager;
  private config: Config;

  private constructor() {
    const openaiApiKey = process.env.OPENAI_API_KEY || '';
    const n8nUrl = process.env.N8N_URL || 'http://localhost:5678';
    const n8nApiKey = process.env.N8N_API_KEY || '';

    if (!openaiApiKey) {
      throw new Error(
        'OPENAI_API_KEY is required. Set it in your .env file.'
      );
    }

    this.config = { openaiApiKey, n8nUrl, n8nApiKey };
  }

  static getInstance(): ConfigManager {
    if (!ConfigManager.instance) {
      ConfigManager.instance = new ConfigManager();
    }
    return ConfigManager.instance;
  }

  getConfig(): Config {
    return this.config;
  }
}

export const configManager = {
  getConfig(): Config {
    return ConfigManager.getInstance().getConfig();
  }
};
