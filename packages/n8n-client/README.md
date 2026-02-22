# @fauxts/n8n-client

REST API client for n8n instance communication.

## Installation

```bash
npm install @fauxts/n8n-client
```

## Usage

```typescript
import { N8nClient } from '@fauxts/n8n-client';

const client = new N8nClient({
  baseUrl: 'https://your-n8n-instance.com',
  apiKey: 'your-api-key'
});

const workflows = await client.getWorkflows();
```

## Features

- Full n8n REST API coverage
- Workflow management (CRUD operations)
- Workflow execution
- Credential management
- Type-safe API responses

