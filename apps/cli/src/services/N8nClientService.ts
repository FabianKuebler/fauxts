import { ConfigService } from '../config/AppConfig';

export class N8nClientService {
  private static instance: N8nClientService;
  private configService: ConfigService;

  private constructor() {
    this.configService = ConfigService.getInstance();
  }

  public static getInstance(): N8nClientService {
    if (!N8nClientService.instance) {
      N8nClientService.instance = new N8nClientService();
    }
    return N8nClientService.instance;
  }

  public async createClient() {
    this.configService.validateN8nConfig();
    
    const config = this.configService.getConfig();
    const { createClient } = await import('@fauxts/n8n-client');
    
    return createClient({
      baseUrl: config.n8nUrl,
      apiKey: config.n8nApiKey
    });
  }

  public getN8nUrl(): string {
    return this.configService.getConfig().n8nUrl;
  }
}