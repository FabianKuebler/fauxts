#!/usr/bin/env node

import { Command } from 'commander';
import { GenerateCommand } from './commands/GenerateCommand';
import { DeleteAllCommand } from './commands/DeleteAllCommand';
import { ListCommand } from './commands/ListCommand';
import { OpenCommand } from './commands/OpenCommand';
import { OpenLatestCommand } from './commands/OpenLatestCommand';
import { UpdateCommand } from './commands/UpdateCommand';
import { GenerateTypesCommand } from './commands/GenerateTypesCommand';
import { DeployTsCommand } from './commands/DeployTsCommand';
import { TypesForCommand } from './commands/TypesForCommand';
import { DownloadNodesCommand } from './commands/DownloadNodesCommand';

const program = new Command();

program
  .name('fauxts')
  .description('🤖 AI-powered n8n workflow generator - Create workflows from natural language')
  .version('0.0.1');

// Register all commands
const commands = [
  new GenerateCommand(),
  new DeployTsCommand(),
  new DeleteAllCommand(),
  new ListCommand(),
  new OpenCommand(),
  new OpenLatestCommand(),
  new UpdateCommand(),
  new GenerateTypesCommand(),
  new TypesForCommand(),
  new DownloadNodesCommand(),
];

commands.forEach(command => command.register(program));

// Add helpful examples
program.on('--help', () => {
  console.log('');
  console.log('Examples:');
  console.log('  $ fauxts generate "When I receive a webhook, send a message to Slack"');
  console.log('  $ fauxts generate "Get data from Google Sheets and email it daily" --name "Daily Report"');
  console.log('  $ fauxts generate "Process payment webhook" --typescript-only');
  console.log('  $ fauxts generate "Backup database to S3" --no-deploy -o workflow.json');
  console.log('  $ fauxts deploy-ts workflow.ts --name "My Workflow"');
  console.log('  $ fauxts deploy-ts workflow.ts --open');
  console.log('  $ fauxts list');
  console.log('  $ fauxts list --limit 10');
  console.log('  $ fauxts open <workflow-id>');
  console.log('  $ fauxts open-latest');
  console.log('  $ fauxts update <workflow-id> workflow.json');
  console.log('  $ fauxts delete-all-workflows');
  console.log('  $ fauxts delete-all-workflows --force');
  console.log('  $ fauxts generate-types -i nodes.json');
  console.log('  $ fauxts generate-types -i base.json -i langchain_nodes.json -o ./types');
  console.log('  $ fauxts generate-types -i nodes.json --verbose --keep-existing');
  console.log('  $ fauxts types-for slack.message.send,spotify.album.*,webhook');
  console.log('  $ fauxts types-for slack.message.*,if -o slack-message-types.ts');
  console.log('  $ fauxts download-nodes');
  console.log('  $ fauxts download-nodes 1.81.0');
  console.log('  $ fauxts download-nodes -p n8n-nodes-langchain -o ./langchain_nodes.json');
  console.log('');
  console.log('Configuration:');
  console.log('  Create a .env file in the project root with:');
  console.log('    OPENAI_API_KEY=your-openai-api-key');
  console.log('    N8N_URL=http://localhost:5678');
  console.log('    N8N_API_KEY=your-n8n-api-key  # optional');
});

program.parse();
