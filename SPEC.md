# faux.ts - Project Overview

## What is this project?
An AI-powered assistant that enables users to create n8n workflows using natural language. Instead of manually dragging and connecting nodes in n8n's visual editor, users can describe what they want in plain English, and the AI generates executable workflows.

## How does n8n represent workflows?
n8n workflows are JSON-based directed acyclic graphs (DAGs):
- **Nodes**: Individual operations (e.g., "HTTP Request", "Slack Send Message")
- **Connections**: Define data flow between nodes
- **Parameters**: Configuration for each node
- **Position**: Visual placement (auto-layouted via dagre)

```json
{
  "nodes": [
    {
      "name": "Webhook",
      "type": "n8n-nodes-base.webhook",
      "position": [250, 300],
      "parameters": { "path": "/invoice" }
    },
    {
      "name": "Slack",
      "type": "n8n-nodes-base.slack",
      "position": [350, 300],
      "parameters": { "channel": "#finance", "text": "New invoice received" }
    }
  ],
  "connections": {
    "Webhook": {
      "main": [[{ "node": "Slack", "type": "main", "index": 0 }]]
    }
  }
}
```

## How the AI Assistant Works

The system implements a three-stage pipeline: classification, generation, and mapping.

### Stage 1: Node Classification
User: "When I receive a webhook, fetch user data from our API and send it to Slack"

**Node Classification Phase:**
- `NodeClassifier.classifyNodes()` processes user query text
- Matches against node registry metadata: `displayName`, `description`, `keywords`, `resources`, `operations`
- Selects 2-15 relevant node patterns from 400+ available
- Returns specific function paths, not just node names
- Example: Query above returns `['webhook', 'httpRequest', 'slack.message.send']`
- Supports extended thinking with configurable reasoning levels

### Stage 2: Code Generation
AI generates TypeScript DSL using selected node types:
```typescript
const webhook_data = n8n.webhook({ path: '/user-update' })
const user_data = n8n.httpRequest(webhook_data, {
  url: 'https://api.example.com/user/{{$json.userId}}',
  method: 'GET'
})
const message = n8n.slack.message.send(user_data, {
  channel: '#user-updates',
  text: n8n.Expression('User {{$json.name}} updated')
})
```

Only selected node TypeScript definitions are loaded (~2-10KB vs 7MB+ full registry).

### Stage 3: Script Mapping (Runtime Execution)
The system uses **runtime execution** with proxy interception:

1. **Worker Thread Execution**: Execute script in sandboxed environment
2. **Proxy Interception**: Capture all `n8n.*` function calls during execution
3. **Incremental Building**: Build workflow structure step-by-step as script runs
4. **Connection Tracking**: Track node relationships based on variable flow
5. **Layout Application**: Apply automatic node positioning using dagre

When `n8n.slack.message.send(input, params)` executes:
- Parse function path to extract node type, resource, operation
- Create workflow node with auto-generated ID (e.g., "Slack1")
- Track connections by examining input parameter relationships
- Record configuration from params object
- Return NodeOutput reference for chaining

### Stage 4: Workflow Deployment
- **JSON Generation**: Transform internal structure to n8n workflow JSON
- **API Deployment**: Deploy to configured n8n instance via REST API

## Configuration

The system uses environment variables for configuration via a `.env` file in the project root:

```
OPENAI_API_KEY=your-openai-api-key
N8N_URL=http://localhost:5678
N8N_API_KEY=your-n8n-api-key
```

- `OPENAI_API_KEY` - Required for AI functionality
- `N8N_URL` - n8n instance URL (optional, enables deployment)
- `N8N_API_KEY` - Optional API key for n8n authentication

## Sandboxed Execution

- **Worker Thread Isolation**: TypeScript scripts execute in isolated worker threads
- **Timeout Protection**: Prevents infinite loops and runaway scripts (30s default)
- **Limited Global Scope**: Only n8n proxy object available in script context

## TypeScript Definitions Generation

### Source: nodes.json
All n8n node definitions are available in a `nodes.json` file that contains the complete structure of available nodes, their resources, operations, and parameters.

### Distributed Type Storage System

To optimize AI prompt size and enable selective type inclusion, the system uses a distributed storage approach:

#### Architecture
```
type-store/
├── index.json           # Master index with metadata
├── base-types.d.ts      # Common types (NodeOutput, Expression)
└── nodes/               # Individual node type files
    ├── spotify.d.ts
    ├── slack.d.ts
    ├── webhook.d.ts
    └── ...
```

#### Master Index (index.json)
Contains searchable metadata for each node:
```json
{
  "nodes": [
    {
      "name": "spotify",
      "displayName": "Spotify",
      "description": "Interact with Spotify API - search music, get albums, tracks",
      "file": "spotify.d.ts",
      "resources": ["album", "artist", "track", "player"],
      "operations": {
        "album": ["get", "search", "getTracks"],
        "artist": ["get", "search", "getAlbums"]
      },
      "keywords": ["music", "audio", "streaming", "song"],
      "size": 5432
    }
  ]
}
```

#### Individual Type Files
Each node gets its own TypeScript definition file:
```typescript
// Type definitions for spotify node
// Auto-generated from node definition

import { NodeOutput, Expression } from '../base-types';

export namespace n8n {
  export namespace spotify {
    export namespace album {
      export interface GetParams {
        id: string | Expression;
      }
      export function get(input: NodeOutput, params: GetParams): NodeOutput;
    }
  }
}
```

#### Smart Type Selection
The `NodeRegistry` class loads only relevant node types:
```typescript
// Query: "send a slack message when webhook is received"
// Selected: ['slack', 'webhook']
// Combined size: ~2KB instead of full 7MB nodes.json
```

### Input/Output Handling

Each node in `nodes.json` defines its inputs and outputs, which determines the function signature:

**Input patterns:**
- `"inputs": ["main"]` → Single input: `func(input: NodeOutput, params)`
- `"inputs": ["main", "secondary"]` → Fixed multiple inputs: `func([input1, input2]: [NodeOutput, NodeOutput], params)`
- `"inputs": "main"` → Dynamic inputs: `func(inputs: NodeOutput[], params)`
- `"inputs": []` or missing → No input (triggers): `func(params)`

**Output patterns:**
- `"outputs": ["main"]` → Single output: returns `NodeOutput`
- `"outputs": ["true", "false"]` → Fixed multiple outputs: returns `[NodeOutput, NodeOutput]`
- `"outputs": "main"` → Dynamic outputs: returns `NodeOutput[]`

### Hierarchical Filtering with displayOptions

Both operations AND parameters use `displayOptions` to control visibility:

**1. Operations filtered by resource:**
```json
{
  "name": "operation",
  "type": "options",
  "displayOptions": {
    "show": {
      "resource": ["album"]
    }
  },
  "options": [
    { "name": "Get", "value": "get" },
    { "name": "Search", "value": "search" }
  ]
}
```

**2. Parameters filtered by resource + operation:**
```json
{
  "name": "albumId",
  "type": "string",
  "required": true,
  "displayOptions": {
    "show": {
      "resource": ["album"],
      "operation": ["get", "getTracks"]
    }
  }
}
```

### Function Generation Process

ts-morph is used to create TypeScript definitions.

1. **Extract structure** from the node definition in nodes.json
2. **Determine input/output signature** based on the `inputs` and `outputs` arrays
3. **Generate functions** based on the hierarchy:
   - With resource & operation: `n8n.[node].[resource].[operation]()`
   - With operation only: `n8n.[node].[operation]()`
   - With resource only: `n8n.[node].[resource]()`
   - Neither: `n8n.[node]()`
4. **For each function**, find parameters with matching `displayOptions` (or no `displayOptions`). Here we only use the "show" property and ignore "hide".
5. **Generate TypeScript types**:
   - Required parameters based on `required: true`
   - Union types for `options` type parameters
   - Proper types for `string`, `number`, `boolean`, `collection`
6. **Duplicate parameters** that appear in multiple operations

## TypeScript DSL Syntax

### Core Concepts
- **Proper TypeScript**: Use `const` declarations
- **No control structures**: Linear data flow only (except for special control flow nodes)
- **Variable assignment**: Represents node outputs (type: `NodeOutput` - a generic type)
- **Expressions**: Use `n8n.Expression()` for dynamic values
- **Destructuring**: Handle nodes with multiple outputs

### Expression Handling
The `n8n.Expression()` function serves as a marker during transformation. When the TypeScript script is mapped to a workflow, any parameter wrapped in `n8n.Expression()` will be treated as an n8n expression (evaluated at runtime) rather than a static string.

```typescript
// Static strings use regular quotes
const message = n8n.slack.message.send(data, {
  channel: '#orders',  // Static configuration
  text: n8n.Expression('New order from {{$json.customer_name}} worth ${{$json.amount}}')  // Dynamic data
})

// Expressions can be used in any parameter that supports them
const enriched = n8n.database.query(data, {
  sql: n8n.Expression('SELECT * FROM customers WHERE id = {{$json.customerId}}')
})
```

### Transformation Approach
The system uses a **Runtime Execution** approach. The AI-generated TypeScript code is executed in a worker thread with a special proxy object that intercepts all `n8n.*` function calls.

When you call `n8n.slack.message.send(input, params)`, the proxy:
1. **Parses the function path** to extract node type, resource, and operation
2. **Creates a workflow node** with auto-generated ID (e.g., "Slack1") and position
3. **Tracks connections** by examining the input parameter (if it's a NodeOutput from a previous node)
4. **Records the configuration** from the params object
5. **Returns a NodeOutput reference** containing the node ID and port index for chaining

### Examples

**Simple Pipeline:**
```typescript
const data = n8n.webhook({ path: '/order' })
const enriched = n8n.database.query(data, {
  sql: n8n.Expression('SELECT * FROM customers WHERE id = {{$json.customerId}}')
})
const result = n8n.slack.message.send(enriched, {
  channel: '#orders',
  text: n8n.Expression('New order from {{$json.customer_name}}')
})
```

### Special Node Types

**IF Node** (fixed tuple outputs):
```typescript
const [trueBranch, falseBranch] = n8n.if(data, {
  conditions: {
    field: n8n.Expression('{{$json.amount}}'),
    operation: 'greater',
    value: 100
  }
})
const highValueAlert = n8n.slack.message.send(trueBranch, { channel: '#high-value' })
const normalProcess = n8n.database.insert(falseBranch, { table: 'orders' })
```

**Switch Node** (fixed tuple outputs based on cases):
```typescript
const [case1, case2, defaultCase] = n8n.switch(data, {
  field: n8n.Expression('{{$json.status}}'),
  cases: {
    case1: 'pending',
    case2: 'approved'
  }
})
const pending_handled = n8n.email.send(case1, { to: 'review@example.com' })
const approved_handled = n8n.slack.message.send(case2, { channel: '#approved' })
const other_handled = n8n.database.log(defaultCase, { table: 'unknown_status' })
```

**Merge Node** (dynamic array inputs):
```typescript
const email_sent = n8n.email.send(data, { to: 'admin@example.com' })
const slack_sent = n8n.slack.message.send(data, { channel: '#alerts' })
const logged = n8n.database.insert(data, { table: 'api_responses' })
const all_done = n8n.merge([email_sent, slack_sent, logged])
```

**Split In Batches** (dynamic array outputs):
```typescript
const batches = n8n.splitInBatches(largeDataset, { batchSize: 100 })
// batches is NodeOutput[] - could be any number of batches
```

**Multi-Input Node Example** (fixed array inputs):
```typescript
// Hypothetical compare node with two fixed inputs
const differences = n8n.compare([dataset1, dataset2], {
  compareBy: 'id',
  outputType: 'differences'
})
```

## AI Nodes and Agent Tools

n8n supports AI agent nodes that can use other nodes as "tools" - capabilities the agent can invoke during execution. This requires special handling in the TypeScript DSL since tools aren't part of the normal linear data flow.

### Tool Definition Pattern
Tools are defined using `n8n.newTool()` which creates a tool object with metadata. The tool's `.input` property is used to build the tool's workflow:

```typescript
// Define a simple tool
const searchTool = n8n.newTool({
  name: "web_search",
  description: "Search the web for information"
})
const searchResult = n8n.httpRequest(searchTool.input, {
  url: 'https://api.search.com/search',
  method: 'POST',
  body: n8n.Expression('{"query": "{{$json.query}}"}')
})

// Define a complex multi-step tool
const customerTool = n8n.newTool({
  name: "customer_lookup",
  description: "Retrieve customer information with order history"
})
const customer = n8n.database.query(customerTool.input, {
  sql: n8n.Expression('SELECT * FROM customers WHERE email = {{$json.email}}')
})
const orders = n8n.database.query(customer, {
  sql: n8n.Expression('SELECT * FROM orders WHERE customer_id = {{$json.id}} LIMIT 5')
})
const summary = n8n.code(orders, {
  code: 'return { customer: items[0], orders: items.slice(1) }'
})

// Create an agent with tools
const agent = n8n.agent(webhook, {
  model: llm,
  memory: memoryNode,
  tools: [searchTool, customerTool]
})
```

### How It Works
1. **Tool Creation**: `n8n.newTool()` creates a tool definition with metadata
2. **Tool Workflow**: Use `toolObject.input` as the starting point for the tool's nodes
3. **Tool Registration**: Pass tool objects to the agent's `tools` array
4. **Execution**: The agent decides when to invoke tools based on the conversation

The workflow builder automatically:
- Identifies all nodes connected from `tool.input` as part of that tool
- Creates proper connections from agent to tool entry points
- Handles tool outputs returning to the agent

## Complete Example: Order Processing Workflow

User request: "When we receive a webhook with order data, check if the amount is over $100. If it is, send to our high-value Slack channel and store in the premium_orders table. Otherwise, just store it in the regular orders table. In all cases, send a confirmation email to the customer."

Generated TypeScript:
```typescript
// Receive order via webhook (trigger - no input)
const order = n8n.webhook({ path: '/new-order', method: 'POST' })

// Check if high-value order (single input, tuple output)
const [highValue, normalValue] = n8n.if(order, {
  conditions: {
    field: n8n.Expression('{{$json.amount}}'),
    operation: 'greater',
    value: 100
  }
})

// Process high-value orders
const slackNotified = n8n.slack.message.send(highValue, {
  channel: '#high-value-orders',
  text: n8n.Expression('🎉 High value order: ${{$json.amount}} from {{$json.customer.email}}')
})
const premiumStored = n8n.database.insert(slackNotified, {
  table: 'premium_orders',
  columns: n8n.Expression('{{$json}}')
})

// Process normal orders
const normalStored = n8n.database.insert(normalValue, {
  table: 'orders',
  columns: n8n.Expression('{{$json}}')
})

// Merge both paths (dynamic inputs, single output)
const processed = n8n.merge([premiumStored, normalStored])

// Send confirmation email to all customers
const confirmed = n8n.email.send(processed, {
  to: n8n.Expression('{{$json.customer.email}}'),
  subject: 'Order Confirmation',
  body: n8n.Expression('Thank you for your order of ${{$json.amount}}. Order ID: {{$json.orderId}}')
})
```

## Package Architecture

The faux.ts is built as a monorepo with specialized packages:

### Core Packages

**@fauxts/core**
- **Purpose**: Main orchestration and configuration management
- **Key Features**:
  - `Orchestrator` class coordinates the full pipeline
  - Environment-based configuration via `.env`
  - Methods: `generateWorkflow()`, `generateTypeScript()`, `mapTypeScriptToWorkflow()`, `deployWorkflow()`
- **Location**: `packages/core/`

**@fauxts/ai-prompt-engine**
- **Purpose**: AI-powered workflow generation
- **Key Features**:
  - `NodeClassifier`: Intelligent node selection from 400+ available
  - `WorkflowGenerator`: TypeScript DSL code generation
  - Supports extended thinking with configurable reasoning levels
  - Two-stage AI pipeline (classification → generation)
- **Location**: `packages/ai-prompt-engine/`

**@fauxts/type-generator**
- **Purpose**: TypeScript type generation from n8n node definitions
- **Key Features**:
  - `NodeRegistry`: Singleton for runtime node metadata access
  - Tree-based storage system with granular selection
  - Pattern-based compilation (e.g., `slack.message.*`)
  - `TreeTypeStoreReader` and `TreeCompiler` for selective loading
- **Location**: `packages/type-generator/`

**@fauxts/script-mapper**
- **Purpose**: TypeScript DSL to n8n workflow JSON conversion
- **Key Features**:
  - Runtime execution with proxy interception
  - Sandboxed worker thread execution (30s timeout)
  - `WorkflowContext` for building workflow incrementally
  - `NodeFactory`, `ConnectionManager`, `LayoutEngine`
  - AI agent and tool support via `createTool()`, `createAgent()`
- **Location**: `packages/script-mapper/`

**@fauxts/script-validator**
- **Purpose**: Validates TypeScript AST against type definitions
- **Key Features**:
  - AST-based validation
  - Type checking for generated scripts
- **Location**: `packages/script-validator/`

**@fauxts/n8n-client**
- **Purpose**: n8n REST API communication
- **Key Features**:
  - Full n8n API coverage (workflows, executions, credentials)
  - Type-safe API responses
  - Methods: `list()`, `get()`, `createWorkflow()`, `update()`, `delete()`
- **Location**: `packages/n8n-client/`

### Infrastructure Packages

**@fauxts/llm**
- **Purpose**: OpenAI API wrapper
- **Key Features**:
  - OpenAI provider with semantic model types (`fast`, `balanced`, `intelligent`)
  - Streaming support via `pipe` parameter
  - Extended thinking support with reasoning levels
  - Retry logic with exponential backoff
  - Singleton pattern via `llm` export
- **Location**: `packages/llm/`

**@fauxts/tracing**
- **Purpose**: Observability and debugging
- **Key Features**:
  - File-based trace logging to temp directory
  - `traceManager.trace()` for logging stages
  - Automatic trace file creation with timestamps
  - Optional VS Code integration
- **Location**: `packages/tracing/`

## User Interfaces

### Web Interface

**Location**: `apps/web/`

**Key Features**:
- Bun.serve() running on port 3000
- Real-time streaming via Server-Sent Events (SSE)
- Keepalive pings every 3 seconds
- Skip deployment option (generate but don't deploy)

**Endpoints**:
- `GET /api/generate?query=...` - SSE stream for workflow generation
- `POST /api/deploy` - Deploy workflow to n8n
- `GET /` - Main HTML interface

**SSE Event Types**:
- `llm-chunk` - Raw LLM streaming output
- `thinking-chunk` - Extended thinking content
- `stage` - Pipeline stage transitions
- `typescript` - Generated TypeScript code
- `workflow` - Final workflow JSON
- `error` - Error messages
- `done` - Generation complete

### Command Line Interface (CLI)

**Location**: `apps/cli/`

**Commands**:
```bash
# Generate and deploy workflow
fauxts generate "Send Slack alerts for high-value orders"
fauxts generate "Daily backup" --name "Backup Workflow"
fauxts generate "Process webhooks" --typescript-only
fauxts generate "Send emails" --no-deploy -o workflow.json

# Deploy existing TypeScript file
fauxts deploy-ts workflow.ts --name "My Workflow"
fauxts deploy-ts workflow.ts --open

# Workflow management
fauxts list
fauxts list --limit 10
fauxts open <workflow-id>
fauxts open-latest
fauxts update <workflow-id> workflow.json
fauxts delete-all-workflows
fauxts delete-all-workflows --force

# Type generation
fauxts generate-types -i nodes.json
fauxts generate-types -i base.json -i langchain_nodes.json -o ./types
fauxts types-for slack.message.send,spotify.album.*,webhook
fauxts types-for slack.message.*,if -o slack-message-types.ts

# Node definitions
fauxts download-nodes
fauxts download-nodes 1.81.0
fauxts download-nodes -p n8n-nodes-langchain -o ./langchain_nodes.json
```

## Integration Flow

### Complete System Data Flow

```
User Query
    ↓
[Web UI or CLI]
    ↓
Orchestrator.generateWorkflow(query)
    ↓
1. NodeClassifier.classifyNodes(query, allNodes)
   - Sends to LLM with optional extended thinking
   - Returns: selectedNodes = ['webhook', 'slack.message.send', ...]
    ↓
2. WorkflowGenerator.generateWorkflow(query, selectedNodes)
   - Loads TypeScript definitions for selected nodes only
   - Prompts LLM to generate TypeScript DSL
   - Returns: TypeScript code
    ↓
3. ScriptMapper.mapToWorkflow(typescript)
   - Creates worker thread with proxy
   - Executes TypeScript, proxy intercepts calls
   - Builds workflow JSON with auto-layout
   - Returns: WorkflowJSON
    ↓
4. N8nClient.createWorkflow(workflowJson)  [optional]
   - POSTs to n8n instance
   - Returns: deployed Workflow with ID
```
