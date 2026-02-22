import { Command } from 'commander';
import { writeFileSync } from 'fs';
import * as path from 'path';
import * as fs from 'fs';
import chalk from 'chalk';
import { BaseCommand } from './BaseCommand';

interface TypesForOptions {
  output?: string;
  verbose?: boolean;
  storeDir?: string;
}

export class TypesForCommand extends BaseCommand {
  public register(program: Command): void {
    program
      .command('types-for')
      .description('Generate TypeScript type definitions for specific node patterns')
      .argument('<patterns>', 'Comma-separated list of patterns (e.g., slack.message.send,spotify.album.*,webhook)')
      .option('-o, --output <file>', 'Output file for the generated TypeScript definitions')
      .option('-v, --verbose', 'Show detailed generation progress', false)
      .option('-s, --store-dir <path>', 'Path to type store directory', './packages/type-generator/type-store')
      .action(async (patterns: string, options: TypesForOptions) => {
        try {
          await this.execute(patterns, options);
        } catch (error) {
          this.handleError('types-for', error);
        }
      });
  }

  private async execute(patternsArg: string, options: TypesForOptions): Promise<void> {
    const { output, verbose, storeDir } = options;
    const patterns = patternsArg.split(',').map(p => p.trim()).filter(p => p.length > 0);

    console.log(chalk.blue('🔍 Generating types for patterns...'));

    if (verbose) {
      console.log(chalk.blue('📋 Patterns requested:'));
      patterns.forEach(pattern => console.log(chalk.blue(`   - ${pattern}`)));
    }

    const resolvedStoreDir = path.resolve(storeDir || './packages/type-generator/type-store');
    if (!fs.existsSync(resolvedStoreDir)) {
      throw new Error(`Type store directory not found at: ${resolvedStoreDir}. Run 'generate-types' command first.`);
    }

    const { TreeCompiler } = await import('@fauxts/type-generator');
    const compiler = new TreeCompiler(resolvedStoreDir);

    if (verbose) {
      console.log(chalk.blue('🔄 Compiling TypeScript definitions...'));
      const allNodes = compiler.getAllNodes();
      console.log(chalk.blue(`📦 Available nodes: ${allNodes.length}`));
    }

    const typescript = compiler.compile(patterns);

    const lines = typescript.split('\n').length;
    const size = Buffer.byteLength(typescript, 'utf8');

    console.log(chalk.green('✅ Type generation complete!'));
    console.log(chalk.blue(`📈 Statistics:`));
    console.log(chalk.blue(`   - Patterns processed: ${patterns.length}`));
    console.log(chalk.blue(`   - Generated lines: ${lines}`));
    console.log(chalk.blue(`   - Total size: ${(size / 1024).toFixed(2)} KB`));

    if (output) {
      const outputPath = path.resolve(output);
      writeFileSync(outputPath, typescript);
      console.log(chalk.green(`💾 Types written to: ${outputPath}`));
    } else {
      console.log(chalk.cyan('\n📝 Generated TypeScript:'));
      console.log(typescript);
    }
  }
}
