import { WorkflowGenerator, type GenerationSettings } from '@fauxts/ai-prompt-engine';
import { ScriptMapper } from '@fauxts/script-mapper';
import { N8nClient, type CreateWorkflowData, type Workflow } from '@fauxts/n8n-client';
import { traceManager } from '@fauxts/tracing';
import type { StreamPipe } from '@fauxts/llm';
import { configManager } from './config.ts';

export interface OrchestratorConfig {
  n8nUrl?: string;
  n8nApiKey?: string;
}

export interface WorkflowGenerationOptions extends GenerationSettings {
  workflowName?: string;
  useThinking?: boolean;
  pipe?: StreamPipe;
  /**
   * Skip deployment to n8n. Returns workflow JSON without deploying.
   * Useful for preview/review flows where user deploys manually.
   * @default false
   */
  skipDeploy?: boolean;
}

export interface WorkflowGenerationResult {
  /** Deployed workflow. Only present if skipDeploy is false. */
  workflow?: Workflow;
  /** Generated workflow JSON. Always present. */
  workflowJson: {
    nodes: any[];
    connections: any;
  };
  typescript: string;
  selectedNodes: string[];
  reasoning?: string;
}

export class Orchestrator {
  private workflowGenerator: WorkflowGenerator;
  private scriptMapper: ScriptMapper;
  private n8nClient?: N8nClient;
  private config: {
    n8nUrl: string;
    n8nApiKey: string;
  };
  private static llmInitialized = false;

  constructor(config?: OrchestratorConfig) {
    const envConfig = configManager.getConfig();

    this.config = {
      n8nUrl: config?.n8nUrl ?? envConfig.n8nUrl,
      n8nApiKey: config?.n8nApiKey ?? envConfig.n8nApiKey,
    };

    // Initialize LLM (only once)
    if (!Orchestrator.llmInitialized) {
      const llmModule = require('@fauxts/llm');
      llmModule.llm.initialize({ apiKey: envConfig.openaiApiKey });
      Orchestrator.llmInitialized = true;
    }

    // Initialize components
    this.workflowGenerator = new WorkflowGenerator();
    this.scriptMapper = new ScriptMapper();

    // Initialize n8n client if URL is provided
    if (this.config.n8nUrl && this.config.n8nUrl.trim() !== '') {
      this.n8nClient = new N8nClient({
        baseUrl: this.config.n8nUrl,
        apiKey: this.config.n8nApiKey,
      });
    }
  }

  /**
   * Generate and deploy a workflow from a natural language query
   */
  async generateWorkflow(
    userQuery: string,
    options?: WorkflowGenerationOptions
  ): Promise<WorkflowGenerationResult> {
    const pipe = options?.pipe;

    try {
      console.log('🤖 Starting workflow generation...');

      // Step 1: Generate TypeScript DSL from user query
      console.log('📝 Generating TypeScript DSL...');
      const generationSettings: GenerationSettings = {
        classificationReasoning: options?.classificationReasoning,
        codegenReasoning: options?.codegenReasoning,
        codegenVerbosity: options?.codegenVerbosity,
      };
      const generationResult = await this.workflowGenerator.generateWorkflow(userQuery, pipe, generationSettings);

      console.log(`✅ Selected ${generationResult.selectedNodes.length} nodes: ${generationResult.selectedNodes.join(', ')}`);
      if (options?.useThinking && generationResult.reasoning) {
        console.log(`💭 Reasoning: ${generationResult.reasoning}`);
      }

      // Send typescript to pipe for streaming UIs
      pipe?.write({ type: 'typescript', data: generationResult.typescript });

      // Step 2: Map TypeScript DSL to n8n workflow JSON
      pipe?.write({ type: 'stage', stage: 'mapping', status: 'start' });
      console.log('🔄 Mapping TypeScript to n8n workflow...');
      const workflowJson = await this.scriptMapper.mapToWorkflow(generationResult.typescript, userQuery);
      pipe?.write({ type: 'stage', stage: 'mapping', status: 'complete' });

      // Send workflow to pipe for streaming UIs
      pipe?.write({ type: 'workflow', data: workflowJson });

      traceManager.trace('Workflow json', workflowJson);

      console.log(`✅ Generated workflow with ${workflowJson.nodes.length} nodes`);

      // Step 3: Deploy to n8n instance (optional)
      if (options?.skipDeploy) {
        pipe?.write({ type: 'stage', stage: 'deploy', status: 'skipped' });
        console.log('⏭️ Skipping deployment (skipDeploy=true)');

        return {
          workflowJson: {
            nodes: workflowJson.nodes,
            connections: workflowJson.connections,
          },
          typescript: generationResult.typescript,
          selectedNodes: generationResult.selectedNodes,
          reasoning: generationResult.reasoning,
        };
      }

      if (!this.n8nClient) {
        throw new Error('n8n client not configured. Please provide N8N_URL and optionally N8N_API_KEY.');
      }

      pipe?.write({ type: 'stage', stage: 'deploy', status: 'start' });
      console.log('🚀 Deploying workflow to n8n...');
      const workflowData: CreateWorkflowData = {
        name: options?.workflowName || `AI Generated: ${userQuery.slice(0, 50)}...`,
        nodes: workflowJson.nodes,
        connections: workflowJson.connections,
        settings: {},
        staticData: {},
      };

      const deployedWorkflow = await this.n8nClient.createWorkflow(workflowData);
      pipe?.write({ type: 'stage', stage: 'deploy', status: 'complete' });
      console.log(`✅ Workflow deployed successfully with ID: ${deployedWorkflow.id}`);

      return {
        workflow: deployedWorkflow,
        workflowJson: {
          nodes: workflowJson.nodes,
          connections: workflowJson.connections,
        },
        typescript: generationResult.typescript,
        selectedNodes: generationResult.selectedNodes,
        reasoning: generationResult.reasoning,
      };

    } catch (error) {
      pipe?.write({ type: 'error', data: (error as Error).message });
      console.error('❌ Error generating workflow:', error);
      throw error;
    }
  }

  /**
   * Generate TypeScript DSL only (without deployment)
   */
  async generateTypeScript(userQuery: string, pipe?: StreamPipe, settings?: GenerationSettings): Promise<{
    typescript: string;
    selectedNodes: string[];
    reasoning?: string;
  }> {
    console.log('🤖 Generating TypeScript DSL only...');
    const result = await this.workflowGenerator.generateWorkflow(userQuery, pipe, settings);
    console.log(`✅ Generated TypeScript with ${result.selectedNodes.length} nodes`);
    return result;
  }

  /**
   * Map TypeScript DSL to n8n workflow JSON
   */
  async mapTypeScriptToWorkflow(typescript: string, userQuery?: string, pipe?: StreamPipe) {
    pipe?.write({ type: 'stage', stage: 'mapping', status: 'start' });
    console.log('🔄 Mapping TypeScript to workflow JSON...');
    const workflowJson = await this.scriptMapper.mapToWorkflow(typescript, userQuery);
    pipe?.write({ type: 'stage', stage: 'mapping', status: 'complete' });
    console.log(`✅ Generated workflow JSON with ${workflowJson.nodes.length} nodes`);
    return workflowJson;
  }

  /**
   * Deploy a workflow JSON to n8n
   */
  async deployWorkflow(workflowJson: any, name: string): Promise<Workflow> {
    if (!this.n8nClient) {
      throw new Error('n8n client not configured. Please provide N8N_URL and optionally N8N_API_KEY.');
    }

    console.log('🚀 Deploying workflow to n8n...');
    const workflowData: CreateWorkflowData = {
      name,
      nodes: workflowJson.nodes,
      connections: workflowJson.connections,
      settings: {},
      staticData: {},
    };

    const deployedWorkflow = await this.n8nClient.createWorkflow(workflowData);
    console.log(`✅ Workflow deployed successfully with ID: ${deployedWorkflow.id}`);
    return deployedWorkflow;
  }

  /**
   * Get n8n client for additional operations
   */
  getN8nClient(): N8nClient | undefined {
    return this.n8nClient;
  }
}
