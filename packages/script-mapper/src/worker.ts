import { parentPort } from 'worker_threads';
import { createContext, runInContext } from 'node:vm';
import { WorkflowContext } from './workflow-context';
import { createN8nProxy } from './proxy';
import type { WorkerInput, WorkerOutput } from './types';

if (!parentPort) {
  throw new Error('This file must be run as a worker thread');
}

parentPort.on('message', (input: WorkerInput) => {
  try {
    const context = new WorkflowContext({userQuery: input.userQuery});
        
    const n8n = createN8nProxy(context);

    const vmContext = createContext({ n8n });
    runInContext(input.typescript, vmContext);

    context.autoLayout();
    const workflow = context.toWorkflowJSON();
    
    const output: WorkerOutput = {
      success: true,
      workflow
    };
    
    parentPort!.postMessage(output);
  } catch (error) {
    const output: WorkerOutput = {
      success: false,
      error: {
        message: error instanceof Error ? error.message : String(error)
      }
    };
    
    parentPort!.postMessage(output);
  }
});