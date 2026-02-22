import { Command } from 'commander';
import { promises as fs } from 'fs';
import { resolve } from 'path';
import chalk from 'chalk';
import { configManager } from '@fauxts/core';
import { BaseCommand } from './BaseCommand';
import { WorkflowService } from '../services/WorkflowService';

export class UpdateCommand extends BaseCommand {
  public register(program: Command): void {
    program
      .command('update <workflowId> <file>')
      .description('Update an existing workflow from a JSON file')
      .action(async (workflowId: string, file: string) => {
        try {
          const service = new WorkflowService();
          const filePath = resolve(process.cwd(), file);

          await fs.access(filePath).catch(() => {
            throw new Error(`File not found: ${filePath}`);
          });

          const fileContent = await fs.readFile(filePath, 'utf-8');
          let workflowData;
          try {
            workflowData = JSON.parse(fileContent);
          } catch {
            throw new Error(`Invalid JSON in file: ${file}`);
          }

          // Verify workflow exists
          await service.fetchWorkflow(workflowId);

          // Extract only updatable fields
          const { name, nodes, connections, settings, staticData, tags } = workflowData;
          const updateData = {
            ...(name && { name }),
            ...(nodes && { nodes }),
            ...(connections && { connections }),
            ...(settings && { settings }),
            ...(staticData && { staticData }),
            ...(tags && { tags })
          };

          console.log(chalk.blue(`🔄 Updating workflow ${workflowId}...`));
          const updatedWorkflow = await service.updateWorkflow(workflowId, updateData);

          console.log(chalk.green('✅ Workflow updated successfully!'));
          console.log(chalk.cyan(`📋 Name: ${updatedWorkflow.name}`));
          console.log(chalk.cyan(`🆔 ID: ${updatedWorkflow.id}`));
          console.log(chalk.cyan(`📅 Updated: ${new Date(updatedWorkflow.updatedAt).toLocaleString()}`));
          console.log(chalk.blue(`🌐 View workflow: ${configManager.getConfig().n8nUrl}/workflow/${workflowId}`));
        } catch (error) {
          this.handleError('update', error);
        }
      });
  }
}
