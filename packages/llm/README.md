# @fauxts/llm

**OpenAI API wrapper with cost tracking, automatic retry logic, and semantic model abstraction.**

This package provides LLM interactions within the fauxts ecosystem, handling API reliability, cost management, and model selection through a clean, type-safe interface.

## Features

- **Semantic Model Types**: Maps business requirements (`fast`, `balanced`, `intelligent`) to OpenAI models
- **Comprehensive Cost Tracking**: Real-time cost calculation, token usage monitoring, running totals
- **Intelligent Retry Logic**: Automatic rate limit detection with exponential backoff and jitter
- **Singleton Pattern**: Ensures consistent cost tracking across the application lifecycle

## Usage

```typescript
import { llm } from '@fauxts/llm';

// Initialize with OpenAI API key (typically done by core package)
llm.initialize({ apiKey: process.env.OPENAI_API_KEY });

// Use semantic model types
const response = await llm.createMessage({
  type: 'balanced',
  max_tokens: 1000,
  messages: [
    { role: 'user', content: 'Explain quantum computing' }
  ]
});

// Monitor usage
const stats = llm.getStats();
console.log(`Total cost: $${stats.totalCost.toFixed(6)}`);
```

## Configuration

Set `OPENAI_API_KEY` in your `.env` file. The package is initialized by the core orchestrator.

## Model Mapping

| Semantic Type | OpenAI Model |
|---------------|-------------|
| `fast` | gpt-5.2 |
| `balanced` | gpt-5.2 |
| `intelligent` | gpt-5.2 |
