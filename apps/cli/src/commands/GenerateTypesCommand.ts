import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';
import { BaseCommand } from './BaseCommand';

interface GenerateTypesOptions {
  input: string[];
  output: string;
  verbose?: boolean;
  keepExisting?: boolean;
}

export class GenerateTypesCommand extends BaseCommand {
  public register(program: Command): void {
    program
      .command('generate-types')
      .description('Generate TypeScript type definitions from n8n node JSON files')
      .option('-i, --input <path>', 'Path to nodes JSON file (can be specified multiple times)', (value, previous: string[]) => {
        return previous ? [...previous, value] : [value];
      }, [])
      .option('-o, --output <path>', 'Output directory for generated types', './packages/type-generator/type-store')
      .option('-v, --verbose', 'Show detailed generation progress', false)
      .option('-k, --keep-existing', 'Keep existing output directory (do not clean)', false)
      .action(async (options: GenerateTypesOptions) => {
        try {
          await this.execute(options);
        } catch (error) {
          this.handleError('generate-types', error);
        }
      });
  }

  private async execute(options: GenerateTypesOptions): Promise<void> {
    const { input, output, verbose, keepExisting } = options;

    if (!input || input.length === 0) {
      throw new Error('At least one input file is required. Use -i <path> to specify node JSON files.');
    }

    console.log(chalk.blue('🚀 Starting type generation...'));

    // Validate all input files exist
    const validatedInputs = input.map(f => {
      const resolved = path.resolve(f);
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        throw new Error(`Input file not found: ${f}`);
      }
      if (!f.endsWith('.json')) {
        throw new Error(`Input file must be a JSON file: ${f}`);
      }
      return resolved;
    });

    if (verbose) {
      console.log(chalk.blue('📁 Input files:'));
      validatedInputs.forEach(file => console.log(chalk.blue(`   - ${file}`)));
      console.log(chalk.blue(`📂 Output directory: ${output}`));
    }

    // Clean output directory if requested
    if (!keepExisting && fs.existsSync(output)) {
      console.log(chalk.blue(`🧹 Cleaning existing output directory: ${output}`));
      this.cleanOutputDirectory(output);
    }

    // Load and merge all node definitions
    const allNodes = this.loadAndMergeNodes(validatedInputs, verbose);
    console.log(chalk.blue(`📊 Total unique nodes to process: ${allNodes.length}`));

    // Create a temporary nodes file for TypeStoreGenerator
    const tempNodesFile = path.join(process.cwd(), '.temp-merged-nodes.json');
    fs.writeFileSync(tempNodesFile, JSON.stringify(allNodes, null, 2));

    try {
      const { TypeStoreGenerator } = await import('@fauxts/type-generator');
      const generator = new TypeStoreGenerator(tempNodesFile, output);

      if (verbose) {
        console.log(chalk.blue('🔄 Generating types...'));
      }

      generator.generateAndStoreAllTypes();

      // Get statistics
      const stats = this.getGenerationStats(output);

      console.log(chalk.green('✅ Type generation complete!'));
      console.log(chalk.blue(`📈 Statistics:`));
      console.log(chalk.blue(`   - Generated files: ${stats.fileCount}`));
      console.log(chalk.blue(`   - Total size: ${(stats.totalSize / 1024).toFixed(2)} KB`));

      if (verbose) {
        console.log(chalk.blue(`\n📁 Generated structure:`));
        console.log(chalk.blue(`   ${output}/`));
        console.log(chalk.blue(`   ├── index.json (metadata)`));
        console.log(chalk.blue(`   ├── base-types.d.ts`));
        console.log(chalk.blue(`   └── nodes/ (${stats.fileCount - 2} node type files)`));
      }
    } finally {
      if (fs.existsSync(tempNodesFile)) {
        fs.unlinkSync(tempNodesFile);
      }
    }
  }

  private loadAndMergeNodes(inputFiles: string[], verbose: boolean): any[] {
    const nodeMap = new Map<string, any>();

    for (const file of inputFiles) {
      if (verbose) {
        console.log(chalk.blue(`📖 Loading nodes from: ${path.basename(file)}`));
      }

      const content = fs.readFileSync(file, 'utf-8');
      const nodes = JSON.parse(content);

      if (!Array.isArray(nodes)) {
        throw new Error(`Invalid nodes file format in ${file}: expected array`);
      }

      let fileNodeCount = 0;
      for (const node of nodes) {
        if (!node.name) {
          console.log(chalk.yellow(`⚠️  Skipping node without name in ${file}`));
          continue;
        }

        const existing = nodeMap.get(node.name);
        if (existing) {
          const existingVersion = this.getNodeVersion(existing);
          const newVersion = this.getNodeVersion(node);

          if (newVersion > existingVersion) {
            nodeMap.set(node.name, node);
            if (verbose) {
              console.log(chalk.blue(`   📝 Updated ${node.name} to version ${newVersion}`));
            }
          }
        } else {
          nodeMap.set(node.name, node);
          fileNodeCount++;
        }
      }

      if (verbose) {
        console.log(chalk.blue(`   ✓ Loaded ${fileNodeCount} unique nodes`));
      }
    }

    return Array.from(nodeMap.values());
  }

  private getNodeVersion(node: any): number {
    if (node.version) {
      if (typeof node.version === 'number') return node.version;
      if (Array.isArray(node.version)) return Math.max(...node.version);
    }
    return node.defaultVersion || 1;
  }

  private cleanOutputDirectory(dirPath: string): void {
    const indexPath = path.join(dirPath, 'index.json');
    if (fs.existsSync(indexPath)) {
      fs.unlinkSync(indexPath);
    }

    const nodesDir = path.join(dirPath, 'nodes');
    if (fs.existsSync(nodesDir) && fs.lstatSync(nodesDir).isDirectory()) {
      const files = fs.readdirSync(nodesDir);
      let removedCount = 0;

      files.forEach(file => {
        if (file !== '.gitkeep') {
          const filePath = path.join(nodesDir, file);
          if (fs.lstatSync(filePath).isDirectory()) {
            fs.rmSync(filePath, { recursive: true });
          } else {
            fs.unlinkSync(filePath);
          }
          removedCount++;
        }
      });

      if (removedCount > 0) {
        console.log(chalk.blue(`   - Removed ${removedCount} files from nodes/`));
      }
    }
  }

  private getGenerationStats(outputDir: string): { fileCount: number; totalSize: number } {
    let fileCount = 0;
    let totalSize = 0;

    const processDir = (dir: string) => {
      for (const file of fs.readdirSync(dir)) {
        const filePath = path.join(dir, file);
        const stats = fs.statSync(filePath);
        if (stats.isDirectory()) {
          processDir(filePath);
        } else {
          fileCount++;
          totalSize += stats.size;
        }
      }
    };

    if (fs.existsSync(outputDir)) {
      processDir(outputDir);
    }

    return { fileCount, totalSize };
  }
}
