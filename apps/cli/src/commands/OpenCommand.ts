import { Command } from 'commander';
import { BaseCommand } from './BaseCommand';
import { WorkflowService } from '../services/WorkflowService';
import { FileService } from '../services/FileService';

export class OpenCommand extends BaseCommand {
  public register(program: Command): void {
    program
      .command('open <workflowId>')
      .description('Open a specific workflow in VS Code')
      .action(async (workflowId: string) => {
        try {
          const service = new WorkflowService();
          const workflow = await service.fetchWorkflow(workflowId);
          service.displayWorkflowInfo(workflow);
          await FileService.openWorkflowInVSCode(workflow);
        } catch (error) {
          this.handleError('open', error);
        }
      });
  }
}
