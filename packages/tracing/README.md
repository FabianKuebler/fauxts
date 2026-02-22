# @fauxts/tracing

Tracing and observability package for the faux.ts using Langfuse.

## Features

- **Trace Management**: Singleton pattern for managing traces across the application
- **Langfuse Integration**: Built-in integration with Langfuse for tracing
- **User Context**: Automatic user context tracking
- **Metadata Support**: Add custom metadata to traces

## Usage

```typescript
import { traceManager } from '@fauxts/tracing';

// Initialize a trace
const trace = traceManager.initTrace('workflow-generation', {
  query: 'Send a webhook to Slack',
  timestamp: new Date().toISOString()
});

// Use the trace in your application
// ...

// Flush traces (typically done on process exit)
await traceManager.flush();
```

## Configuration

Set environment variables:
- `LANGFUSE_PUBLIC_KEY` - Your Langfuse public key
- `LANGFUSE_SECRET_KEY` - Your Langfuse secret key
- `USER` - Optional user identifier (defaults to system user)

## API

### `initTrace(name, metadata?)`
Initialize a new trace with a name and optional metadata

### `getTrace()`
Get the current trace instance (throws if not initialized)

### `flush()`
Flush all pending traces to Langfuse