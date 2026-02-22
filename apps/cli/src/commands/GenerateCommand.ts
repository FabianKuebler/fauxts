import { Command } from 'commander';
import { writeFileSync } from 'fs';
import { Orchestrator, configManager } from '@fauxts/core';
import { traceManager } from '@fauxts/tracing';
import chalk from 'chalk';
import { BaseCommand } from './BaseCommand';
import { FileService } from '../services/FileService';

interface GenerateOptions {
  output?: string;
  name?: string;
  typescriptOnly?: boolean;
  deploy?: boolean;
  trace?: boolean;
  open?: boolean;
}

export class GenerateCommand extends BaseCommand {
  public register(program: Command): void {
    program
      .command('generate')
      .description('Generate and deploy n8n workflow from natural language')
      .argument('<prompt>', 'Natural language description of the workflow')
      .option('-o, --output <file>', 'Output file for the generated workflow JSON')
      .option('-n, --name <name>', 'Name for the workflow')
      .option('--typescript-only', 'Generate TypeScript DSL only (no deployment)')
      .option('--no-deploy', 'Generate workflow JSON but do not deploy')
      .option('--trace', 'Enable tracing for debugging')
      .option('--open', 'Open the workflow in browser after deployment')
      .action(async (prompt: string, options: GenerateOptions) => {
        try {
          await this.execute(prompt, options);
        } catch (error) {
          this.handleError('generate', error);
        }
      });
  }

  private async execute(prompt: string, options: GenerateOptions): Promise<void> {
    traceManager.init('fauxts-cli', options.trace || false);
    const orchestrator = new Orchestrator();

    if (options.typescriptOnly) {
      await this.generateTypescriptOnly(orchestrator, prompt, options);
      return;
    }

    if (options.deploy === false) {
      await this.generateWorkflowOnly(orchestrator, prompt, options);
      return;
    }

    await this.generateAndDeploy(orchestrator, prompt, options);
  }

  private async generateTypescriptOnly(orchestrator: Orchestrator, prompt: string, options: GenerateOptions): Promise<void> {
    console.log(chalk.blue('🤖 Generating TypeScript DSL...'));
    const result = await orchestrator.generateTypeScript(prompt);

    console.log(chalk.green('✅ TypeScript DSL generated successfully!'));
    console.log(result.typescript);

    if (options.output) {
      writeFileSync(options.output, result.typescript);
      console.log(chalk.blue(`💾 File saved to: ${options.output}`));
    }
  }

  private async generateWorkflowOnly(orchestrator: Orchestrator, prompt: string, options: GenerateOptions): Promise<void> {
    console.log(chalk.blue('🤖 Generating workflow JSON...'));
    const tsResult = await orchestrator.generateTypeScript(prompt);
    const workflowJson = await orchestrator.mapTypeScriptToWorkflow(tsResult.typescript, prompt);

    console.log(chalk.green('✅ Workflow JSON generated successfully!'));

    if (options.output) {
      writeFileSync(options.output, JSON.stringify(workflowJson, null, 2));
      console.log(chalk.blue(`💾 File saved to: ${options.output}`));
    } else {
      console.log(JSON.stringify(workflowJson, null, 2));
    }
  }

  private async generateAndDeploy(orchestrator: Orchestrator, prompt: string, options: GenerateOptions): Promise<void> {
    console.log(chalk.blue('🚀 Starting complete workflow generation...'));
    const result = await orchestrator.generateWorkflow(prompt, {
      workflowName: options.name,
      useThinking: true,
    });

    console.log(chalk.green('✅ Workflow created and deployed successfully!'));
    console.log(chalk.cyan(`📋 Workflow ID: ${result.workflow.id}`));
    console.log(chalk.cyan(`📋 Workflow Name: ${result.workflow.name}`));
    console.log(chalk.cyan(`📋 Nodes: ${result.workflow.nodes.length}`));
    console.log(chalk.cyan(`📋 Selected Node Types: ${result.selectedNodes.join(', ')}`));

    if (result.reasoning) {
      console.log(chalk.dim(`\n💭 AI Reasoning: ${result.reasoning}`));
    }

    if (options.output) {
      writeFileSync(options.output, JSON.stringify({
        workflow: result.workflow,
        typescript: result.typescript,
        selectedNodes: result.selectedNodes,
        reasoning: result.reasoning,
      }, null, 2));
      console.log(chalk.blue(`💾 File saved to: ${options.output}`));
    }

    if (options.open) {
      const workflowUrl = `${configManager.getConfig().n8nUrl}/workflow/${result.workflow.id}`;
      FileService.openUrlInBrowser(workflowUrl);
    }
  }
}
