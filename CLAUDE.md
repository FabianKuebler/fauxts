# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

AI-powered n8n workflow generator. Converts natural language → TypeScript DSL → n8n workflow JSON.

**How it works:**
1. TypeScript API generated from n8n's 400+ node descriptions (3,000+ function signatures)
2. LLM writes code against these types
3. JS Proxy intercepts each call and builds the workflow graph

## Development Commands

**Important:** Never build code. TypeScript is run directly with Bun.

```bash
# Start web interface with hot reload (main entry point)
bun run dev

# CLI workflow generation
bun run generate "When webhook received, send to Slack"

# Regenerate TypeScript definitions from n8n nodes
bun run download-nodes           # fetch node definitions from npm
bun run generate-types           # generate types from nodes.json
```

### CLI Commands

```bash
cd apps/cli && bun run src/index.ts <command>

# Available commands:
generate <prompt>          # Generate and deploy workflow
generate-types             # Generate TypeScript definitions
download-nodes [version]   # Download n8n node definitions
delete-all-workflows       # Clear all workflows from n8n
```

## Architecture

```
User Query
    ↓
NodeClassifier (selects relevant nodes from 400+)
    ↓
WorkflowGenerator (LLM generates TypeScript DSL)
    ↓
ScriptMapper (proxy intercepts n8n.* calls, builds JSON)
    ↓
N8nClient (deploys to n8n instance)
```

### Key Packages

| Package | Purpose |
|---------|---------|
| `@fauxts/core` | `Orchestrator` - main coordinator |
| `@fauxts/ai-prompt-engine` | `NodeClassifier`, `WorkflowGenerator` |
| `@fauxts/script-mapper` | Proxy-based TypeScript → workflow JSON |
| `@fauxts/script-validator` | TypeScript AST validation |
| `@fauxts/type-generator` | Generates TypeScript from n8n node definitions |
| `@fauxts/n8n-client` | n8n REST API client |
| `@fauxts/llm` | OpenAI wrapper with streaming |
| `@fauxts/tracing` | File-based trace logging |

### Entry Points

- **Web:** `apps/web/src/server.ts` - Bun.serve() with SSE streaming
- **CLI:** `apps/cli/src/index.ts` - Commander-based CLI

## Environment Variables

Configure via `.env` in project root:

```
OPENAI_API_KEY=...     # Required
N8N_URL=...            # Optional - enables deployment
N8N_API_KEY=...        # Optional - n8n authentication
```
