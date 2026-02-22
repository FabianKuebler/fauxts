# @fauxts/ai-prompt-engine

## Overview

The AI Prompt Engine is the cognitive core of the faux.ts system. It transforms natural language workflow descriptions into structured TypeScript code using advanced AI classification and generation techniques. This package bridges the gap between human intent and executable n8n workflows through intelligent node selection and code generation.

## Architecture

The package implements a **two-stage AI pipeline**:

1. **Node Classification** → Intelligent selection of relevant n8n nodes from thousands of available options
2. **Workflow Generation** → TypeScript DSL code generation using selected nodes and their type definitions

### Core Components

```
ai-prompt-engine/
├── NodeClassifier     # Analyzes user intent and selects relevant nodes
├── WorkflowGenerator  # Orchestrates full workflow generation pipeline  
├── HarmfulQueryDetector # Safety layer to prevent malicious workflow generation
└── Configuration      # Centralized config management
```

## How It Works

### 1. User Query Processing

```typescript
"Send a Slack message when a webhook is received with order data over $100"
```

### 2. Node Classification (NodeClassifier)

**Purpose**: From thousands of available n8n nodes, intelligently select only the ones relevant to the user's workflow.

**Process**:
- Analyzes user query semantically
- Matches intent to node capabilities
- Returns focused list (typically 2-15 nodes instead of 2000+)
- Provides reasoning for selections

**Benefits**:
- Reduces AI context size dramatically (from 7MB+ to ~2-10KB)
- Improves generation accuracy by eliminating noise
- Enables processing of large node repositories

### 3. Type Definition Loading

Uses the **distributed type system** from `@fauxts/type-generator`:
- Loads TypeScript definitions only for selected nodes
- Maintains type safety while keeping prompts lightweight
- Accesses hierarchical parameter definitions (resource → operation → parameters)

### 4. Workflow Generation (WorkflowGenerator)

**Purpose**: Generate executable TypeScript code using the n8n DSL syntax.

**Process**:
- Takes user query + selected node types
- Generates TypeScript code following n8n DSL patterns
- Handles complex scenarios (conditionals, loops, multiple outputs)
- Provides proper variable chaining and parameter configuration

**Output Example**:
```typescript
const webhook_data = n8n.webhook({ path: '/orders' })
const [highValue, normalValue] = n8n.if(webhook_data, {
  conditions: {
    field: n8n.Expression('{{$json.amount}}'),
    operation: 'greater', 
    value: 100
  }
})
const slack_notification = n8n.slack.message.send(highValue, {
  channel: '#high-value-orders',
  text: n8n.Expression('Order ${{$json.amount}} from {{$json.customer}}')
})
```

### 5. Safety Layer (HarmfulQueryDetector)

**Purpose**: Prevent generation of workflows that could be used maliciously.

**Process**:
- Analyzes user queries for harmful intent
- Blocks generation of workflows involving data exfiltration, system attacks, etc.
- Returns detailed reasoning for blocked queries
- Fails securely (blocks on parsing errors)

## API Reference

### NodeClassifier

Intelligently selects relevant nodes from large node repositories.

```typescript
import { NodeClassifier } from '@fauxts/ai-prompt-engine';

const classifier = new NodeClassifier();

// Classify nodes for a user query
const result = await classifier.classifyNodes(
  'Send a Slack message when a webhook is received',
  nodeList, // Array of NodeInfo objects
  {
    useThinking: true,  // Enable AI reasoning traces
    maxNodes: 10        // Limit number of selected nodes
  }
);

// Result structure
interface ClassificationResult {
  selectedNodes: string[];  // Names of selected nodes
  reasoning?: string;       // AI explanation of selection
}
```

**Batch Processing**: For very large node lists (1000+), use batch classification:

```typescript
const result = await classifier.classifyNodesBatch(
  userQuery,
  allNodes,
  50 // Process 50 nodes at a time, then refine selection
);
```

### WorkflowGenerator  

Orchestrates the complete workflow generation pipeline.

```typescript
import { WorkflowGenerator } from '@fauxts/ai-prompt-engine';

const generator = new WorkflowGenerator();

// Generate complete workflow from natural language
const result = await generator.generateWorkflow(
  'Send Slack notifications for high-value orders from webhook data'
);

// Result structure
interface GenerationResult {
  typescript: string;        // Generated TypeScript DSL code
  selectedNodes: string[];   // Nodes used in the workflow
  reasoning?: string;        // AI explanation of node selection
}
```

**Internal Process**:
1. Loads all available nodes from `NodeRegistry`
2. Classifies relevant nodes using `NodeClassifier`  
3. Retrieves type definitions for selected nodes
4. Generates TypeScript code with proper typing and syntax

### HarmfulQueryDetector

Provides safety screening for user queries.

```typescript
import { HarmfulQueryDetector } from '@fauxts/ai-prompt-engine';

const detector = new HarmfulQueryDetector();

const result = await detector.detectHarmfulQuery(
  'Create a workflow that downloads all customer data and emails it'
);

// Result structure  
interface DetectionResult {
  isHarmful: boolean;   // Whether query appears malicious
  reason?: string;      // Explanation if harmful
}
```

## Dependencies

### Core Dependencies
- `@fauxts/llm` - Centralized LLM interface for AI operations
- `@fauxts/tracing` - Debugging and observability for AI operations
- `@fauxts/type-generator` - Distributed type system for n8n nodes

## Configuration

Configuration is handled via the `.env` file. The `OPENAI_API_KEY` must be set. The LLM is initialized by the core orchestrator before this package is used.

## Integration Points

### Input Sources
- **User queries** - Natural language workflow descriptions
- **Node metadata** - From `@fauxts/type-generator` package
- **Configuration** - API keys, model settings, safety parameters

### Output Targets  
- **TypeScript DSL code** - Consumed by `@fauxts/script-mapper`
- **Node selection data** - Used for type loading optimization
- **Tracing data** - Sent to observability system

## Performance Characteristics

### Node Classification
- **Input**: 2000+ nodes (~7MB JSON)
- **Output**: 2-15 nodes (~2-10KB types)
- **Compression ratio**: ~1000:1
- **Batch processing**: Handles unlimited node counts via intelligent batching

### Workflow Generation
- **Context size**: Optimized for selected nodes only
- **Generation time**: ~2-5 seconds for typical workflows
- **Token usage**: ~500-2000 tokens for most workflows
- **Thinking mode**: Optional AI reasoning traces for debugging

### Safety Detection
- **Latency**: ~100-500ms for query analysis
- **Token usage**: ~50-200 tokens for typical queries
- **Error handling**: Fails securely (blocks on errors)

## Development

### Available Scripts
```bash
bun run build        # Compile TypeScript
bun run test         # Run test suite  
bun run typecheck    # Type checking without compilation
bun run dev          # Watch mode development

# Examples (if available)
bun run example              # Node classification examples
bun run example:generate     # Full workflow generation
bun run example:simple       # Basic generation tests
bun run example:view         # View example outputs
```

### Testing Strategy
- Unit tests for individual components
- Integration tests for full pipeline
- Safety tests for harmful query detection
- Performance tests for large node sets

## Future Enhancements

### Planned Features
- **Caching layer** - Cache classification results for similar queries
- **Context learning** - Learn from user feedback to improve selections
- **Multi-language support** - Support for queries in multiple languages
- **Advanced safety** - More sophisticated harmful content detection

### Optimization Opportunities
- **Parallel processing** - Concurrent node classification and type loading
- **Semantic caching** - Cache semantically similar queries
- **Progressive refinement** - Multi-pass classification for complex queries

## Error Handling

The package implements comprehensive error handling:

### NodeClassifier Errors
- **JSON parsing failures** - When AI response is malformed
- **LLM communication errors** - Network/API issues
- **Invalid node references** - When selected nodes don't exist

### WorkflowGenerator Errors  
- **Type loading failures** - When node types can't be retrieved
- **Code extraction errors** - When TypeScript can't be parsed from AI response
- **Classification failures** - When node selection fails

### HarmfulQueryDetector Errors
- **Detection failures** - Defaults to blocking (safe mode)
- **Response parsing errors** - Assumes harmful (conservative approach)

All errors are logged via the tracing system for debugging and monitoring.