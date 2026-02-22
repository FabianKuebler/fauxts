# @fauxts/cli

🤖 AI-powered command-line tool for generating n8n workflows from natural language descriptions.

## Installation

```bash
# Install dependencies
npm install

# Build the CLI
npm run build

# Link globally (optional)
npm link
```

## Usage

### Generate and Deploy Workflow

```bash
# Generate and deploy a complete workflow
fauxts generate "When I receive a webhook, send a message to Slack"

# With custom name
fauxts generate "Process payment notifications" --name "Payment Processor"
```

### Generate TypeScript Only

```bash
# Generate TypeScript DSL without deployment
fauxts generate "Send daily reports via email" --typescript-only

# Save to file
fauxts generate "Backup database to S3" --typescript-only -o workflow.ts
```

### Generate Workflow JSON (No Deployment)

```bash
# Generate workflow JSON but don't deploy
fauxts generate "Sync data between databases" --no-deploy

# Save to file
fauxts generate "Process CSV uploads" --no-deploy -o workflow.json
```

## Commands

### `generate <prompt>`
Generate and deploy n8n workflow from natural language description.

Options:
- `-o, --output <file>` - Output file for results
- `-n, --name <name>` - Name for the workflow
- `--typescript-only` - Generate TypeScript DSL only
- `--no-deploy` - Generate workflow JSON but do not deploy

### `validate <file>`
Validate n8n workflow JSON file (coming soon).

### `deploy <file>`
Deploy workflow to n8n instance (coming soon).

## Examples

```bash
# Simple webhook to Slack
fauxts generate "When webhook received, post to #alerts channel in Slack" 

# Database backup
fauxts generate "Daily at 2 AM, backup PostgreSQL database to AWS S3"

# Email processing
fauxts generate "Monitor Gmail for invoices, extract data, save to Google Sheets"

# API integration  
fauxts generate "Fetch GitHub issues daily, create Notion database entries"
```
