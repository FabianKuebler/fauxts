import chalk from 'chalk';

export class ErrorHandler {
  public static handle(error: unknown): void {
    console.error(chalk.red('❌ Error:'));
    
    if (error instanceof Error) {
      console.error(chalk.red(error.message));
      this.handleSpecificErrors(error);
    } else {
      console.error(chalk.red(String(error)));
    }
    
    process.exit(1);
  }

  public static handleCommandError(commandName: string, error: unknown): void {
    console.error(chalk.red(`❌ Error in ${commandName} command:`));
    
    if (error instanceof Error) {
      console.error(chalk.red(error.message));
      this.handleSpecificErrors(error);
    } else {
      console.error(chalk.red(String(error)));
    }
    
    process.exit(1);
  }

  private static handleSpecificErrors(error: Error): void {
    if (error.message.includes('ANTHROPIC_API_KEY')) {
      console.error(chalk.yellow('\n💡 Hint: Configure your Anthropic API key in config.yaml:'));
      console.error(chalk.yellow('   anthropic:'));
      console.error(chalk.yellow('     apiKey: "your-api-key-here"'));
      return;
    }
    
    if (error.message.includes('n8n client not configured') || error.message.includes('N8N_URL')) {
      console.error(chalk.yellow('\n💡 Hint: Configure your n8n instance in config.yaml:'));
      console.error(chalk.yellow('   n8n:'));
      console.error(chalk.yellow('     defaultUrl: "http://localhost:5678"'));
      console.error(chalk.yellow('     defaultApiKey: "your-api-key"  # optional'));
      return;
    }

    if (error.message.includes('Failed to fetch workflow')) {
      console.error(chalk.yellow('\n💡 Workflow not found.'));
      console.error(chalk.yellow("   Use 'fauxts list' to see available workflows."));
      return;
    }
  }
}