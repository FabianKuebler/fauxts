# @fauxts/type-generator

A specialized TypeScript type generation system for n8n workflows that converts raw node definitions into hierarchical TypeScript interfaces with selective compilation capabilities.

## Overview

This package transforms n8n's node definition JSON files into TypeScript type definitions using a tree-based storage architecture. It generates precise function signatures, parameter interfaces, and enables AI systems to work with n8n workflows using type-safe TypeScript DSL code.

### Key Features

- **Tree-Based Storage**: Hierarchical type organization enabling granular selection
- **Version Management**: Automatic handling of multiple node versions and parameter versioning
- **Display Options Processing**: Intelligent parameter filtering based on resource/operation context
- **Pattern-Based Compilation**: Selective type inclusion using pattern matching
- **Runtime Registry**: Unified access to node metadata for other packages

## Architecture

### Core Components

```
├── generation/           # Build-time type generation
│   ├── TypeStoreGenerator  # Main orchestrator - converts nodes.json to tree store
│   ├── TreeBuilder         # Creates hierarchical node structures
│   └── TreeCompiler        # Pattern-based type compilation
├── registry/            # Runtime access layer
│   ├── NodeRegistry        # Singleton registry for node metadata access
│   └── TreeTypeStoreReader # Low-level store reading
└── types/              # Core type definitions
```

### Data Flow

```
nodes.json → TypeStoreGenerator → TreeBuilder → index.json (tree store)
                                                      ↓
AI System ← TreeCompiler ← pattern selection ← TreeTypeStoreReader
```

## Input Specification

### nodes.json Format
The package expects n8n node definitions with this structure:

```typescript
interface RawNodeDefinition {
  name: string;                    // e.g., "n8n-nodes-base.slack"
  displayName: string;             // e.g., "Slack"
  group?: string[];                // e.g., ["communication"]
  inputs?: string | string[];      // Input configuration
  outputs?: string | string[];     // Output configuration
  properties?: PropertyDefinition[]; // Parameters and their display options
  version?: number | number[];     // Supported versions
  description?: string;
}

interface PropertyDefinition {
  name: string;                    // Parameter name
  displayName: string;             // Human-readable name
  type: string;                    // Parameter type (string, number, options, etc.)
  required?: boolean;              // Whether parameter is required
  displayOptions?: {               // Conditional display rules
    show?: Record<string, any[]>;  // Show when conditions match
    hide?: Record<string, any[]>;  // Hide when conditions match
  };
  options?: OptionDefinition[];    // For enum-like parameters
}
```

## Tree Storage System

### Storage Structure
Generated types are stored in `type-store/index.json` with this format:

```typescript
interface TreeStoreIndex {
  generated: string;              // Generation timestamp
  totalNodes: number;             // Count of processed nodes
  baseTypesContent: string;       // Base TypeScript definitions
  nodes: NodeTree[];              // Tree structures for all nodes
}

interface NodeTree {
  name: string;                   // Node base name (e.g., "slack")
  displayName: string;            // Display name
  _description: string;           // Description
  _type: 'namespace' | 'function'; // Node structure type
  _content?: string;              // Generated TypeScript (for functions)
  _children?: Record<string, TreeNode>; // Child namespaces/functions
  _metadata: {                    // Runtime metadata
    group?: string[];
    version?: number;
    inputs: InputMetadata;
    outputs: OutputMetadata;
    resources?: string[];
    operations?: Record<string, string[]>;
  };
}
```

### Node Classification

**Function Nodes**: Simple nodes without resources/operations
```typescript
// Example: webhook node
n8n.webhook(params: WebhookParams): NodeOutput;
```

**Namespace Nodes**: Complex nodes with resources and operations
```typescript
// Example: slack node
n8n.slack.message.send(input: NodeOutput, params: SlackMessageSendParams): NodeOutput;
n8n.slack.channel.create(input: NodeOutput, params: SlackChannelCreateParams): NodeOutput;
```

## Type Generation Process

### 1. Input Processing
- **Node Grouping**: Groups nodes by base name (removes version suffixes)
- **Version Selection**: Automatically selects the latest version for each node
- **Validation**: Ensures required properties exist

### 2. Tree Building
For each node, `TreeBuilder` performs:

**Structure Analysis**:
```typescript
// Determines node structure
const hasResources = node.properties?.some(p => p.name === 'resource');
const hasOperations = node.properties?.some(p => p.name === 'operation');

if (!hasResources && !hasOperations) {
  // Simple function node
  tree._type = 'function';
} else {
  // Complex namespace node
  tree._type = 'namespace';
  tree._children = buildChildren();
}
```

**Parameter Processing**:
- Filters parameters based on `displayOptions` conditions
- Handles resource/operation scoping
- Processes version-specific parameters
- Generates TypeScript interfaces

**Input/Output Handling**:
```typescript
// Different input patterns
inputs: []                    → function(params)          // Triggers
inputs: ["main"]             → function(input, params)   // Single input
inputs: ["main", "aux"]      → function([input1, input2], params) // Fixed multiple
inputs: "main"               → function(inputs, params)  // Dynamic

// Different output patterns  
outputs: ["main"]            → NodeOutput               // Single
outputs: ["true", "false"]   → [NodeOutput, NodeOutput] // Fixed multiple
outputs: "main"              → NodeOutput[]             // Dynamic
```

### 3. TypeScript Generation
The system generates:

**Parameter Interfaces**:
```typescript
export interface SlackMessageSendParams {
  /** The channel to send the message to */
  channel: string | Expression;
  /** The message text */
  text: string | Expression;
  /** Optional username override */
  username?: string | Expression;
}
```

**Function Signatures**:
```typescript
/**
 * Send Message
 * Sends a message to a channel or user
 */
export function send(
  input: NodeOutput, 
  params: SlackMessageSendParams
): NodeOutput;
```

## Pattern-Based Compilation

### Pattern Syntax
The `TreeCompiler` supports flexible pattern matching:

| Pattern | Description | Example |
|---------|-------------|---------|
| `node` | Full node inclusion | `slack` → All slack functions |
| `node.namespace` | Namespace inclusion | `slack.message` → All message functions |
| `node.namespace.function` | Specific function | `slack.message.send` → Only send function |
| `node.namespace.*` | Namespace wildcard | `slack.*` → All namespaces |

### Compilation Process
```typescript
const compiler = new TreeCompiler('./type-store');

// Select specific patterns
const typeScript = compiler.compile([
  'webhook',           // Simple webhook function
  'slack.message',     // All message operations  
  'spotify.track.search' // Specific search function
]);

// Returns combined TypeScript definitions
```

## Runtime API

### NodeRegistry
Central access point for node metadata:

```typescript
import { NodeRegistry } from '@fauxts/type-generator';

const registry = NodeRegistry.getInstance();

// Node queries
const node = registry.getNodeDefinition('slack');
const isValid = registry.nodeExists('webhook');
const isTrigger = registry.isTriggerNode('manualTrigger');

// Input/output information
const inputCount = registry.getNodeInputCount('merge');    // -1 for dynamic
const outputCount = registry.getNodeOutputCount('if');     // 2 for [true, false]

// Type compilation
const types = registry.getCombinedTypes(['slack', 'webhook']);
const size = registry.calculateSize(['slack.message.send']);
```

### Search and Discovery
```typescript
// Text-based search
const results = registry.searchNodes('email');
const allNodes = registry.getAllNodes();

// Pattern-based compilation
const compiler = new TreeCompiler();
const matches = compiler.searchNodes('send');
```

## Build-Time Usage

### Basic Generation
```typescript
import { TypeStoreGenerator } from '@fauxts/type-generator';

// Single file
const generator = new TypeStoreGenerator('./nodes.json', './type-store');
generator.generateAndStoreAllTypes();
```

### Multiple File Merging
```typescript
// Merge multiple node files
const allNodes = TypeStoreGenerator.loadAndMergeNodes([
  './core-nodes.json',
  './langchain-nodes.json',
  './custom-nodes.json'
]);

const generator = new TypeStoreGenerator(allNodes, './type-store');
generator.generateAndStoreAllTypes();
```

## CLI Integration

Via the main CLI application:
```bash
# Generate types from single file
bun run src/index.ts generate-types -i nodes.json -o ./type-store

# Merge multiple files
bun run src/index.ts generate-types -i core.json -i langchain.json -o ./types

# Verbose generation with existing directory preservation
bun run src/index.ts generate-types -i nodes.json --verbose --keep-existing
```

## Advanced Features

### Version Handling
The system handles complex version conditions:
```typescript
// Parameter with version conditions
{
  "name": "newFeature",
  "displayOptions": {
    "show": {
      "@version": [
        { "_cnd": { "gte": 2 } }  // Show in version 2 and above
      ]
    }
  }
}
```

### Complex Parameter Types
Supports all n8n parameter types:
- **Collections**: Nested object parameters
- **Fixed Collections**: Arrays of structured objects  
- **Assignment Collections**: Dynamic key-value assignments
- **Filters**: Complex condition structures
- **Multi-options**: Array selections

### Performance Optimization
- **Tree traversal**: Efficient pattern matching
- **Lazy loading**: Load only requested types
- **Caching**: Registry-level caching for repeated access
- **Size estimation**: Calculate type definition sizes before compilation

## Dependencies

- **ts-morph**: TypeScript AST manipulation and formatting
- **Node.js fs/path**: File system operations

## Package Integration

This package serves as the foundation for:
- **@fauxts/ai-prompt-engine**: Node classification and type selection
- **@fauxts/script-mapper**: Runtime workflow construction
- **@fauxts/core**: Orchestrator integration

## Development

```bash
# Development mode with hot reload
npm run dev

# Build TypeScript
npm run build  

# Type checking
npm run typecheck

# Run tests
npm test
```