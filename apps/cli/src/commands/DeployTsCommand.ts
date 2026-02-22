import { Command } from 'commander';
import { readFileSync } from 'fs';
import { Orchestrator, configManager } from '@fauxts/core';
import { traceManager } from '@fauxts/tracing';
import chalk from 'chalk';
import { BaseCommand } from './BaseCommand';
import { FileService } from '../services/FileService';

interface DeployTsOptions {
  name?: string;
  trace?: boolean;
  open?: boolean;
  prompt?: string;
}

export class DeployTsCommand extends BaseCommand {
  public register(program: Command): void {
    program
      .command('deploy-ts')
      .description('Deploy a TypeScript DSL file as an n8n workflow')
      .argument('<file>', 'Path to TypeScript DSL file')
      .option('-n, --name <name>', 'Name for the workflow')
      .option('--trace', 'Enable tracing for debugging')
      .option('--open', 'Open the workflow in browser after deployment')
      .option('-p, --prompt <prompt>', 'Original prompt used to generate the TypeScript (for better mapping)')
      .action(async (file: string, options: DeployTsOptions) => {
        try {
          await this.execute(file, options);
        } catch (error) {
          this.handleError('deploy-ts', error);
        }
      });
  }

  private async execute(file: string, options: DeployTsOptions): Promise<void> {
    traceManager.init('fauxts-cli', options.trace || false);

    const typescript = readFileSync(file, 'utf-8');
    if (!typescript.trim()) {
      throw new Error(`File ${file} is empty`);
    }

    const orchestrator = new Orchestrator();

    console.log(chalk.blue('🔄 Mapping TypeScript to workflow JSON...'));
    const workflowJson = await orchestrator.mapTypeScriptToWorkflow(
      typescript,
      options.prompt || 'TypeScript DSL deployment'
    );

    const workflowName = options.name ||
      file.split('/').pop()?.replace(/\.[^/.]+$/, '') ||
      'Deployed Workflow';

    console.log(chalk.blue('🚀 Deploying workflow to n8n...'));
    const deployedWorkflow = await orchestrator.deployWorkflow(workflowJson, workflowName);

    console.log(chalk.green('✅ Workflow deployed successfully!'));
    console.log(chalk.cyan(`📋 Workflow ID: ${deployedWorkflow.id}`));
    console.log(chalk.cyan(`📋 Workflow Name: ${deployedWorkflow.name}`));
    console.log(chalk.cyan(`📋 Nodes: ${deployedWorkflow.nodes.length}`));

    if (options.open) {
      const workflowUrl = `${configManager.getConfig().n8nUrl}/workflow/${deployedWorkflow.id}`;
      FileService.openUrlInBrowser(workflowUrl);
    }
  }
}
