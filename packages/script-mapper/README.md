# @fauxts/script-mapper

Maps TypeScript DSL scripts to n8n workflows using runtime execution with proxy interception.

## Overview

The `script-mapper` package is a critical component of the faux.ts that transforms TypeScript DSL code into n8n workflow JSON. It uses a runtime execution approach where TypeScript code is executed in a sandboxed worker thread with a proxy object that intercepts all `n8n.*` function calls to build the workflow structure incrementally.

## Features

- **Runtime Execution**: Executes TypeScript scripts in a sandboxed worker thread
- **Proxy Interception**: Captures n8n function calls to build workflow structure  
- **AI Agent Support**: Full support for n8n AI agents, tools, and LangChain integration
- **Tool System**: Create single-node and multi-node tools for AI agents
- **Expression Support**: Handles n8n expressions with `n8n.Expression()`
- **Multiple Output Nodes**: Supports IF, Switch nodes with tuple outputs
- **Dynamic Input Nodes**: Supports Merge nodes with array inputs
- **Automatic Layout**: Intelligent node positioning using dagre algorithm
- **Connection Management**: Handles standard and AI-specific connection types

## Installation

```bash
npm install @fauxts/script-mapper
```

## Quick Start

```typescript
import { ScriptMapper } from '@fauxts/script-mapper';

const mapper = new ScriptMapper({
  timeout: 30000 // 30 second timeout
});

const script = `
  const webhook = n8n.webhook({ path: '/order' });
  const slack = n8n.slack.message.send(webhook, {
    channel: '#orders',
    text: n8n.Expression('New order from {{$json.customer}}')
  });
`;

const workflow = await mapper.mapToWorkflow(script, 'Order processing workflow');
console.log(JSON.stringify(workflow, null, 2));
```

## Core Architecture

### Runtime Execution Approach

The script-mapper uses a unique runtime execution strategy:

1. **TypeScript Validation**: (Optional) Validates scripts against n8n type definitions
2. **Worker Thread Execution**: Runs script in isolated sandboxed environment  
3. **Proxy Interception**: JavaScript Proxy objects capture all `n8n.*` function calls
4. **Incremental Building**: Workflow structure built step-by-step during execution
5. **Connection Tracking**: Maintains relationships between nodes based on variable flow
6. **Layout Application**: Automatic node positioning using graph layout algorithms

### Key Components

#### WorkflowContext
- **Purpose**: Main workflow orchestration and node management
- **Responsibilities**:
  - Node creation and tracking via NodeFactory and AiNodeFactory
  - Connection management via ConnectionManager  
  - Layout positioning via LayoutEngine
  - Workflow JSON generation

#### ToolContext  
- **Purpose**: Specialized context for AI agent tools
- **Features**:
  - Extends WorkflowContext for tool-specific functionality
  - Handles single-node vs multi-node tool detection
  - Generates tool workflow JSON for complex tools

#### NodeFactory vs AiNodeFactory
- **NodeFactory**: Creates standard n8n nodes (webhook, slack, database, etc.)
- **AiNodeFactory**: Creates AI/LangChain nodes (agent, lmChatOpenAi, toolWorkflow, etc.)
- Both handle parameter processing and expression conversion

#### ConnectionManager
- **Purpose**: Manages all types of node connections
- **Connection Types**:
  - `main`: Standard data flow connections
  - `ai_tool`: Agent to tool connections
  - `ai_memory`: Agent to memory connections  
  - `ai_languageModel`: Agent to LLM connections

## Script Syntax

### Basic Linear Workflow

```typescript
const data = n8n.webhook({ path: '/api' });
const enriched = n8n.httpRequest(data, { 
  url: 'https://api.example.com/enrich',
  method: 'POST'
});
const result = n8n.database.insert(enriched, {
  table: 'results'
});
```

### Conditional Workflow (IF Node)

```typescript
const order = n8n.webhook({ path: '/order' });
const [highValue, normalValue] = n8n.if(order, {
  conditions: {
    field: n8n.Expression('{{$json.amount}}'),
    operation: 'greater', 
    value: 100
  }
});

const premium = n8n.slack.message.send(highValue, { 
  channel: '#vip' 
});
const standard = n8n.email.send(normalValue, { 
  to: 'standard@example.com' 
});
```

### Merge Multiple Branches

```typescript
const email = n8n.email.send(data, { to: 'admin@example.com' });
const slack = n8n.slack.message.send(data, { channel: '#alerts' });
const db = n8n.database.insert(data, { table: 'logs' });

const merged = n8n.merge([email, slack, db]);
```

## AI Agent Support

**Note**: The AI agent functionality currently uses a manual implementation specific to LangChain nodes. In the future, this is planned to be generalized to work with any n8n node types through the standard node registry system, similar to how regular nodes are handled.

### Simple Agent with Tools

```typescript
// Create a web search tool
const searchTool = n8n.newTool({
  name: 'web_search',
  description: 'Search the web for information'
});
const searchResult = n8n.httpRequest(searchTool.input, {
  url: 'https://api.search.com/search',
  method: 'POST',
  body: n8n.Expression('{"query": "{{$json.query}}"}')
});

// Create agent workflow
const webhook = n8n.webhook({ path: '/chat' });
const agent = n8n.agent(webhook, {
  tools: [searchTool],
  prompt: 'You are a helpful assistant that can search the web'
});
```

### Chat Agent (Trigger + Agent)

```typescript
// Create tools
const databaseTool = n8n.newTool({
  name: 'customer_lookup',
  description: 'Look up customer information'
});
const customer = n8n.database.query(databaseTool.input, {
  sql: n8n.Expression('SELECT * FROM customers WHERE email = {{$json.email}}')
});

// Create chat agent (includes chat trigger automatically)
const chatAgent = n8n.chatAgent({
  tools: [databaseTool],
  prompt: 'You are a customer service assistant'
});
```

### Complex Multi-Step Tools

```typescript
const customerTool = n8n.newTool({
  name: 'customer_analysis',
  description: 'Analyze customer data and order history'
});

// Multi-step tool workflow
const customer = n8n.database.query(customerTool.input, {
  sql: n8n.Expression('SELECT * FROM customers WHERE id = {{$json.customer_id}}')
});
const orders = n8n.database.query(customer, {
  sql: n8n.Expression('SELECT * FROM orders WHERE customer_id = {{$json.id}} ORDER BY created_at DESC LIMIT 5')
});
const analysis = n8n.code.runOnceForAllItems(orders, {
  code: `
    const customer = items[0];
    const orders = items.slice(1);
    return {
      customer_name: customer.name,
      total_orders: orders.length,
      total_spent: orders.reduce((sum, order) => sum + order.amount, 0),
      last_order_date: orders[0]?.created_at
    };
  `
});

// Use in chat agent
const chatAgent = n8n.chatAgent({
  tools: [customerTool],
  prompt: 'You can analyze customer data to help with support requests'
});
```

## Tool System

### Tool Types

**Single-Node Tools**: Simple tools with one operation
- Automatically converted to tool version (e.g., `httpRequest` → `httpRequestTool`)
- Connected directly to agent via `ai_tool` connection

**Multi-Node Tools**: Complex tools with multiple steps  
- Wrapped in `toolWorkflow` node
- Tool workflow includes `executeWorkflowTrigger` as entry point
- Entire workflow JSON embedded in tool parameters

### Tool Creation Process

1. **Tool Definition**: `n8n.newTool()` creates tool object with metadata
2. **Tool Workflow**: Use `tool.input` as starting point for tool operations
3. **Tool Detection**: System automatically detects single vs multi-node tools
4. **Tool Integration**: Tools connected to agents via specialized connection types

## Expression Handling

The `n8n.Expression()` function marks dynamic values for n8n expression evaluation:

```typescript
// Static configuration
const slack = n8n.slack.message.send(data, {
  channel: '#orders'
});

// Dynamic content from workflow data
const slack = n8n.slack.message.send(data, {
  channel: '#orders',
  text: n8n.Expression('Order {{$json.order_id}} from {{$json.customer_name}}')
});
```

During transformation:
- `n8n.Expression('{{$json.field}}')` → `"={{$json.field}}"`
- Expressions processed recursively through all parameter objects
- Preserves n8n's native expression syntax

## API Reference

### ScriptMapper

```typescript
class ScriptMapper {
  constructor(options?: ScriptMapperOptions)
  mapToWorkflow(script: string, userQuery?: string): Promise<WorkflowJSON>
}

interface ScriptMapperOptions {
  timeout?: number;     // Execution timeout in milliseconds (default: 30000)
  typesPath?: string;   // Path to TypeScript type definitions  
}
```

### Core Types

```typescript
interface WorkflowJSON {
  nodes: WorkflowNode[];
  connections: Record<string, ConnectionMap>;
  meta?: WorkflowMeta;
}

interface WorkflowNode {
  name: string;
  type: string;
  position: [number, number];
  parameters: Record<string, any>;
  typeVersion?: number;
}

interface Tool {
  input: NodeOutput;
}

interface NodeOutput {
  nodeId: string;
  portIndex: number;
  context: WorkflowContext | ToolContext;
}
```

## Connection Types

### Standard Connections
- **main**: Regular data flow between nodes
- Used for all standard n8n node connections

### AI-Specific Connections  
- **ai_tool**: Agent to tool connections
- **ai_memory**: Agent to memory node connections
- **ai_languageModel**: Agent to LLM connections

## Node ID Generation

The system generates predictable, human-readable node IDs:
- **Format**: `{NodeType}{Counter}` (e.g., `Slack1`, `HttpRequest2`)
- **Uniqueness**: Per-node-type counter ensures unique IDs
- **Case Handling**: First letter capitalized for readability

## Layout System

### Automatic Positioning
- Uses **dagre** library for graph layout
- Positions nodes with proper spacing and alignment
- Handles complex workflows with multiple branches and merges

### Layout Process
1. **Initial Positioning**: All nodes start at `[0, 0]`
2. **Graph Analysis**: dagre analyzes node relationships  
3. **Position Calculation**: Optimal positions calculated based on graph topology
4. **Position Assignment**: Final coordinates assigned to all nodes

## Error Handling

### Error Types
- **Runtime Errors**: Node not found, invalid connections, script execution failures
- **Timeout Errors**: Script execution exceeds configured timeout
- **Worker Errors**: Failures in sandboxed execution environment

### Error Messages
- Clear error descriptions with context
- Node type validation against type store
- Connection validation for input/output compatibility

## Performance Considerations

- **Worker Thread Overhead**: ~10-50ms startup time per execution
- **Auto Layout**: O(V + E) complexity with dagre algorithm  
- **Memory Management**: Isolated worker prevents memory leaks
- **Type Validation**: Scales with script complexity (when enabled)

## Security

- **Sandboxed Execution**: Worker threads provide complete isolation
- **No File System Access**: Scripts cannot read/write files
- **Timeout Protection**: Prevents infinite loops and runaway scripts
- **Limited Global Scope**: Only n8n proxy object available in script context

## Integration Points

### Type System Integration
- **NodeRegistry**: Validates node types against type store
- **Type Store**: Provides node metadata for validation and I/O determination  
- **Expression Validation**: Ensures proper n8n expression syntax

### AI Assistant Integration  
- **Input**: Receives TypeScript DSL code from AI generator
- **Output**: Produces n8n workflow JSON for deployment  
- **Metadata**: Preserves user query for workflow documentation

## Limitations

1. **Linear Execution**: Scripts must execute top-to-bottom
2. **No Control Flow**: Beyond special control nodes (if, switch, merge)
3. **No Async/Await**: Synchronous execution model only
4. **Fixed Output Ports**: Dynamic output count determined at build time
5. **No Traditional Loops**: Cannot represent iterative workflows

## Testing

Run the full test suite:
```bash
npm test
```

Run tests with coverage:
```bash
npm run test -- --coverage
```

Run specific test categories:
```bash
# Basic functionality
npm test tests/e2e/basic.test.ts

# Agent functionality  
npm test tests/agent/

# Complex workflows
npm test tests/e2e/complex-workflows.test.ts
```

## Examples

### Complete Order Processing Workflow

```typescript
// Receive order via webhook
const order = n8n.webhook({ path: '/new-order', method: 'POST' });

// Check if high-value order  
const [highValue, normalValue] = n8n.if(order, {
  conditions: {
    field: n8n.Expression('{{$json.amount}}'),
    operation: 'greater',
    value: 100
  }
});

// Process high-value orders
const slackNotified = n8n.slack.message.send(highValue, {
  channel: '#high-value-orders',
  text: n8n.Expression('🎉 High value order: ${{$json.amount}} from {{$json.customer.email}}')
});
const premiumStored = n8n.database.insert(slackNotified, {
  table: 'premium_orders',
  columns: n8n.Expression('{{$json}}')
});

// Process normal orders
const normalStored = n8n.database.insert(normalValue, {
  table: 'orders', 
  columns: n8n.Expression('{{$json}}')
});

// Merge both paths
const processed = n8n.merge([premiumStored, normalStored]);

// Send confirmation email
const confirmed = n8n.email.send(processed, {
  to: n8n.Expression('{{$json.customer.email}}'),
  subject: 'Order Confirmation',
  body: n8n.Expression('Thank you for your order of ${{$json.amount}}. Order ID: {{$json.orderId}}')
});
```

### AI Customer Service Agent

```typescript
// Create customer lookup tool
const customerTool = n8n.newTool({
  name: 'customer_lookup',
  description: 'Look up customer information and order history'
});
const customer = n8n.database.query(customerTool.input, {
  sql: n8n.Expression('SELECT * FROM customers WHERE email = {{$json.email}}')
});
const orders = n8n.database.query(customer, {
  sql: n8n.Expression('SELECT * FROM orders WHERE customer_id = {{$json.id}} LIMIT 5')
});

// Create knowledge base search tool
const knowledgeTool = n8n.newTool({
  name: 'knowledge_search', 
  description: 'Search company knowledge base for answers'
});
const search = n8n.httpRequest(knowledgeTool.input, {
  url: 'https://api.knowledge.com/search',
  method: 'POST',
  body: n8n.Expression('{"query": "{{$json.query}}"}')
});

// Create chat agent with tools
const chatAgent = n8n.chatAgent({
  tools: [customerTool, knowledgeTool],
  prompt: `You are a customer service assistant. You can:
    - Look up customer information and order history
    - Search the knowledge base for answers
    - Provide helpful and friendly responses`
});
```

