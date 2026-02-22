import { Command } from 'commander';
import chalk from 'chalk';

export abstract class BaseCommand {
  public abstract register(program: Command): void;

  protected handleError(commandName: string, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    console.error(chalk.red(`❌ Error in ${commandName} command:`));
    console.error(chalk.red(message));
    process.exit(1);
  }
}
