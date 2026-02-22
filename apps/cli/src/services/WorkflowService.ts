import { N8nClient } from '@fauxts/n8n-client';
import { configManager } from '@fauxts/core';
import chalk from 'chalk';

export interface WorkflowListOptions {
  limit?: number;
}

export class WorkflowService {
  private client: N8nClient;

  constructor() {
    const config = configManager.getConfig();
    if (!config.n8nUrl) {
      throw new Error('N8N_URL is required. Set it in your .env file.');
    }
    this.client = new N8nClient({
      baseUrl: config.n8nUrl,
      apiKey: config.n8nApiKey,
    });
  }

  public getN8nUrl(): string {
    return configManager.getConfig().n8nUrl;
  }

  public async fetchAllWorkflows(options: WorkflowListOptions = {}): Promise<any[]> {
    const workflows: any[] = [];
    let cursor: string | undefined;
    const limit = options.limit || Number.MAX_SAFE_INTEGER;

    do {
      const response = await this.client.workflows.list(100, cursor);
      workflows.push(...response.data);
      cursor = response.nextCursor;

      if (workflows.length >= limit) {
        workflows.splice(limit);
        break;
      }
    } while (cursor);

    return workflows;
  }

  public async fetchWorkflow(workflowId: string): Promise<any> {
    return await this.client.workflows.get(workflowId);
  }

  public async fetchLatestWorkflow(): Promise<any> {
    const response = await this.client.workflows.list(1);

    if (response.data.length === 0) {
      throw new Error('No workflows found');
    }

    return await this.client.workflows.get(response.data[0].id);
  }

  public async deleteAllWorkflows(): Promise<{ deletedCount: number; failedCount: number }> {
    const workflows = await this.fetchAllWorkflows();

    if (workflows.length === 0) {
      throw new Error('No workflows found to delete');
    }

    console.log(chalk.cyan(`📊 Found ${workflows.length} workflow(s) to delete.`));
    console.log(chalk.blue('🗑️  Deleting workflows...'));

    let deletedCount = 0;
    let failedCount = 0;

    for (const workflow of workflows) {
      try {
        await this.client.workflows.delete(workflow.id);
        deletedCount++;
        console.log(chalk.green(`✓ Deleted: ${workflow.name} (${workflow.id})`));
      } catch (error) {
        failedCount++;
        console.error(chalk.red(`✗ Failed to delete: ${workflow.name} (${workflow.id}) - ${error instanceof Error ? error.message : String(error)}`));
      }
    }

    return { deletedCount, failedCount };
  }

  public async updateWorkflow(workflowId: string, data: any): Promise<any> {
    return await this.client.workflows.update(workflowId, data);
  }

  public displayWorkflowList(workflows: any[]): void {
    if (workflows.length === 0) {
      console.log(chalk.yellow('⚠️  No workflows found.'));
      return;
    }

    console.log(chalk.green(`\n✅ Found ${workflows.length} workflow(s):\n`));

    workflows.forEach((workflow) => {
      const updatedAt = new Date(workflow.updatedAt).toLocaleString();
      console.log(`${workflow.active ? '🟢' : '⚫'} ${workflow.id.padEnd(20)} ${workflow.name.padEnd(40)} ${updatedAt}`);
    });

    console.log(chalk.dim(`\n💡 Use 'fauxts open <workflow-id>' to open a specific workflow`));
  }

  public displayWorkflowInfo(workflow: any): void {
    console.log(chalk.cyan(`📋 Opening workflow: ${workflow.name} (${workflow.id})`));
    console.log(chalk.cyan(`📅 Last updated: ${new Date(workflow.updatedAt).toLocaleString()}`));
  }
}
