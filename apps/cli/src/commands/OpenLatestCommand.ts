import { Command } from 'commander';
import { BaseCommand } from './BaseCommand';
import { WorkflowService } from '../services/WorkflowService';
import { FileService } from '../services/FileService';

export class OpenLatestCommand extends BaseCommand {
  public register(program: Command): void {
    program
      .command('open-latest')
      .description('Open the most recent workflow in VS Code')
      .action(async () => {
        try {
          const service = new WorkflowService();
          const workflow = await service.fetchLatestWorkflow();
          service.displayWorkflowInfo(workflow);
          await FileService.openWorkflowInVSCode(workflow);
        } catch (error) {
          this.handleError('open-latest', error);
        }
      });
  }
}
