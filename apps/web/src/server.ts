import path from 'path';
import { Orchestrator, configManager, type StreamPipe, type PipeEvent, type GenerationSettings, type ReasoningLevel, type VerbosityLevel } from '@fauxts/core';
import { renderPage } from './template.tsx';

const VALID_REASONING: ReasoningLevel[] = ['none', 'low', 'medium', 'high'];
const VALID_VERBOSITY: VerbosityLevel[] = ['none', 'low', 'medium', 'high'];

function parseSettings(url: URL): GenerationSettings {
  const clsReasoning = url.searchParams.get('cls_reasoning');
  const genReasoning = url.searchParams.get('gen_reasoning');
  const genVerbosity = url.searchParams.get('gen_verbosity');

  const settings: GenerationSettings = {};
  if (clsReasoning && VALID_REASONING.includes(clsReasoning as ReasoningLevel)) {
    settings.classificationReasoning = clsReasoning as ReasoningLevel;
  }
  if (genReasoning && VALID_REASONING.includes(genReasoning as ReasoningLevel)) {
    settings.codegenReasoning = genReasoning as ReasoningLevel;
  }
  if (genVerbosity && VALID_VERBOSITY.includes(genVerbosity as VerbosityLevel)) {
    settings.codegenVerbosity = genVerbosity as VerbosityLevel;
  }
  return settings;
}

const PORT = Number(process.env.PORT) || 3000;

function getDeployAvailable(): boolean {
  try {
    const config = configManager.getConfig();
    return !!(config.n8nUrl && config.n8nUrl.trim() !== '' && config.n8nApiKey && config.n8nApiKey.trim() !== '');
  } catch {
    return false;
  }
}

const deployAvailable = getDeployAvailable();
const html = renderPage({ deployAvailable });

const publicDir = path.resolve(import.meta.dir, '../public');

const contentTypes: Record<string, string> = {
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function sseEvent(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function handleGenerate(url: URL): Response {
  const query = url.searchParams.get('query');
  if (!query) {
    return new Response(sseEvent('error', { message: 'Missing query parameter' }), {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  }

  const settings = parseSettings(url);

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(sseEvent(event, data)));
      };

      // Send SSE comments every 3s to prevent Bun idle timeout
      const keepalive = setInterval(() => {
        controller.enqueue(encoder.encode(': keepalive\n\n'));
      }, 3000);

      const pipe: StreamPipe = {
        write(event: PipeEvent) {
          if (event.type === 'llm-chunk') {
            send('llm-chunk', { text: event.data });
          } else if (event.type === 'thinking-chunk') {
            send('thinking-chunk', { text: event.data });
          } else if (event.type === 'stage') {
            send('stage', { stage: event.stage, status: event.status, data: event.data });
          } else if (event.type === 'typescript') {
            send('typescript', { code: event.data });
          } else if (event.type === 'workflow') {
            send('workflow', { json: event.data });
          } else if (event.type === 'error') {
            send('error', { message: event.data });
          }
        },
      };

      (async () => {
        try {
          const orchestrator = new Orchestrator();

          // Generate workflow with validation, skip deployment (user deploys manually)
          await orchestrator.generateWorkflow(query, {
            pipe,
            skipDeploy: true,
            ...settings,
          });

          send('done', {});
        } catch (err) {
          send('error', { message: (err as Error).message });
        } finally {
          clearInterval(keepalive);
          controller.close();
        }
      })();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}

async function handleDeploy(req: Request): Promise<Response> {
  if (!deployAvailable) {
    return Response.json({ success: false, error: 'Deploy not available. Set N8N_URL and N8N_API_KEY.' }, { status: 400 });
  }

  try {
    const body = await req.json() as { json: unknown; name?: string };
    const orchestrator = new Orchestrator();
    const workflow = await orchestrator.deployWorkflow(body.json, body.name || 'AI Generated Workflow');
    return Response.json({ success: true, workflow });
  } catch (err) {
    return Response.json({ success: false, error: (err as Error).message }, { status: 500 });
  }
}

function handleStatic(pathname: string): Response {
  const filePath = path.join(publicDir, pathname.replace('/public/', ''));
  const ext = path.extname(filePath);
  const file = Bun.file(filePath);
  return new Response(file, {
    headers: { 'Content-Type': contentTypes[ext] || 'application/octet-stream' },
  });
}

const EMPTY_GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

Bun.serve({
  port: PORT,
  idleTimeout: 255,
  async fetch(req) {
    const url = new URL(req.url);

    if (req.method === 'GET' && url.pathname === '/') {
      return new Response(html, { headers: { 'Content-Type': 'text/html' } });
    }

    if (req.method === 'GET' && url.pathname === '/api/generate') {
      return handleGenerate(url);
    }

    if (req.method === 'POST' && url.pathname === '/api/deploy') {
      return handleDeploy(req);
    }

    if (req.method === 'GET' && url.pathname === '/favicon.ico') {
      return new Response(EMPTY_GIF, { headers: { 'Content-Type': 'image/gif' } });
    }

    if (req.method === 'GET' && url.pathname.startsWith('/public/')) {
      return handleStatic(url.pathname);
    }

    return new Response('Not Found', { status: 404 });
  },
});

console.log(`Server running at http://localhost:${PORT}`);
