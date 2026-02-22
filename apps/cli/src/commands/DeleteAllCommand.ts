import { Command } from 'commander';
import chalk from 'chalk';
import { BaseCommand } from './BaseCommand';
import { WorkflowService } from '../services/WorkflowService';

interface DeleteAllOptions {
  force?: boolean;
}

export class DeleteAllCommand extends BaseCommand {
  public register(program: Command): void {
    program
      .command('delete-all-workflows')
      .description('Delete all workflows from n8n instance')
      .option('--force', 'Skip confirmation prompt')
      .action(async (options: DeleteAllOptions) => {
        try {
          const service = new WorkflowService();

          if (!options.force) {
            const workflows = await service.fetchAllWorkflows();
            if (workflows.length === 0) {
              console.log(chalk.yellow('⚠️  No workflows found to delete.'));
              return;
            }

            const readline = await import('readline');
            const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
            const answer = await new Promise<string>((resolve) => {
              rl.question(`⚠️  Are you sure you want to delete ALL ${workflows.length} workflows? This cannot be undone! (yes/no): `, resolve);
            });
            rl.close();

            if (answer.toLowerCase() !== 'yes' && answer.toLowerCase() !== 'y') {
              console.log(chalk.blue('❌ Operation cancelled.'));
              return;
            }
          }

          const { deletedCount, failedCount } = await service.deleteAllWorkflows();

          console.log(chalk.green(`\n✅ Successfully deleted ${deletedCount} workflow(s).`));
          if (failedCount > 0) {
            console.error(chalk.red(`❌ Failed to delete ${failedCount} workflow(s).`));
          }
        } catch (error) {
          if (error instanceof Error && error.message === 'No workflows found to delete') {
            console.log(chalk.yellow('⚠️  No workflows found to delete.'));
            return;
          }
          this.handleError('delete-all-workflows', error);
        }
      });
  }
}
