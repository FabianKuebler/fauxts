import { Command } from 'commander';
import { BaseCommand } from './BaseCommand';
import { WorkflowService } from '../services/WorkflowService';

interface ListOptions {
  limit: string;
}

export class ListCommand extends BaseCommand {
  public register(program: Command): void {
    program
      .command('list')
      .description('List all workflows')
      .option('-l, --limit <number>', 'Limit number of workflows to display', '50')
      .action(async (options: ListOptions) => {
        try {
          const service = new WorkflowService();
          const limit = parseInt(options.limit) || 50;
          const workflows = await service.fetchAllWorkflows({ limit });
          service.displayWorkflowList(workflows);
        } catch (error) {
          this.handleError('list', error);
        }
      });
  }
}
