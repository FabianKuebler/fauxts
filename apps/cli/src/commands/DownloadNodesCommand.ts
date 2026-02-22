import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execSync } from 'child_process';
import chalk from 'chalk';
import { BaseCommand } from './BaseCommand';

const DEFAULT_VERSION = '1.81.0';

interface DownloadNodesOptions {
  output: string;
  package: string;
}

export class DownloadNodesCommand extends BaseCommand {
  public register(program: Command): void {
    program
      .command('download-nodes')
      .description('Download nodes.json from an n8n nodes package on npm')
      .argument('[version]', `Package version (default: ${DEFAULT_VERSION})`, DEFAULT_VERSION)
      .option('-o, --output <path>', 'Output path for nodes.json', path.resolve(__dirname, '../../../../packages/type-generator/nodes.json'))
      .option('-p, --package <name>', 'npm package name', 'n8n-nodes-base')
      .action(async (version: string, options: DownloadNodesOptions) => {
        try {
          await this.execute(version, options);
        } catch (error) {
          this.handleError('download-nodes', error);
        }
      });
  }

  private async execute(version: string, options: DownloadNodesOptions): Promise<void> {
    const { output, package: packageName } = options;
    const outputPath = path.resolve(output);

    console.log(chalk.blue(`📦 Downloading ${packageName}@${version}...`));

    const url = `https://registry.npmjs.org/${packageName}/-/${packageName}-${version}.tgz`;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'n8n-nodes-'));
    const tgzPath = path.join(tmpDir, `${packageName}.tgz`);

    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Failed to download ${url}: ${res.status} ${res.statusText}`);
      }

      const tgz = await res.arrayBuffer();
      fs.writeFileSync(tgzPath, Buffer.from(tgz));
      console.log(chalk.blue(`📥 Downloaded tarball (${(tgz.byteLength / 1024 / 1024).toFixed(1)} MB)`));

      execSync(`tar xzf ${tgzPath} -C ${tmpDir} package/dist/types/nodes.json`, {
        stdio: 'pipe',
      });

      const extractedPath = path.join(tmpDir, 'package', 'dist', 'types', 'nodes.json');
      if (!fs.existsSync(extractedPath)) {
        throw new Error(`nodes.json not found in ${packageName}@${version} at package/dist/types/nodes.json`);
      }

      const outputDir = path.dirname(outputPath);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      fs.copyFileSync(extractedPath, outputPath);

      const stats = fs.statSync(outputPath);
      console.log(chalk.green(`✅ Saved nodes.json from ${packageName}@${version}`));
      console.log(chalk.blue(`   ${outputPath} (${(stats.size / 1024 / 1024).toFixed(1)} MB)`));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
}
