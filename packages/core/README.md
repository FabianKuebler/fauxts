# @fauxts/core

Core orchestration package that coordinates all components of the faux.ts.

## Features

- **Workflow Orchestration**: Coordinates the complete pipeline from natural language to deployed n8n workflows
- **Configuration Management**: Environment-based configuration via `.env`
- **Harmful Query Detection**: Built-in safety checks to prevent malicious workflow generation
- **TypeScript Generation**: Generates TypeScript DSL from natural language descriptions using AI
- **Script Mapping**: Converts TypeScript DSL to n8n workflow JSON via runtime execution
- **Workflow Deployment**: Deploys workflows to configured n8n instances

## Architecture

The core package integrates several specialized packages:
- `@fauxts/ai-prompt-engine` - AI-powered workflow generation and harmful query detection
- `@fauxts/script-mapper` - TypeScript DSL to workflow JSON conversion
- `@fauxts/n8n-client` - n8n API communication
- `@fauxts/tracing` - Debug tracing and monitoring

## Usage

```typescript
import { Orchestrator } from '@fauxts/core';

// Uses .env for all settings
const orchestrator = new Orchestrator();

// Generate and deploy a complete workflow
const result = await orchestrator.generateWorkflow(
  "When I receive a webhook, send a message to Slack",
  {
    workflowName: "Webhook to Slack",
    useThinking: true
  }
);

console.log(`Deployed workflow: ${result.workflow.id}`);
```

## Configuration

Set environment variables in `.env`:

```
OPENAI_API_KEY=your-openai-api-key
N8N_URL=http://localhost:5678
N8N_API_KEY=your-n8n-api-key
```

### Constructor Override Options

```typescript
interface OrchestratorConfig {
  n8nUrl?: string;     // Override .env
  n8nApiKey?: string;  // Override .env
}
```

## API Reference

### Core Methods

- `generateWorkflow(query, options?)` - Complete pipeline: natural language -> TypeScript -> workflow JSON -> deployment
- `generateTypeScript(query)` - Generate TypeScript DSL only (no deployment)
- `mapTypeScriptToWorkflow(typescript, userQuery?)` - Convert TypeScript DSL to workflow JSON
- `deployWorkflow(workflowJson, name)` - Deploy pre-built workflow JSON
- `checkHarmfulQuery(query)` - Safety check for potentially harmful queries
- `getN8nClient()` - Access the configured n8n client

## Dependencies

- **@fauxts/ai-prompt-engine**: AI workflow generation and safety
- **@fauxts/script-mapper**: TypeScript to JSON conversion
- **@fauxts/n8n-client**: n8n API integration
- **@fauxts/tracing**: Debug tracing
- **@fauxts/llm**: OpenAI language model abstraction
