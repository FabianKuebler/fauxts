import { Worker } from 'worker_threads';
import * as path from 'path';
import type { WorkerInput, WorkerOutput, WorkflowJSON } from './types';

export class ScriptExecutor {
  private workerPath: string;
  private timeout: number;

  constructor(options?: { timeout?: number }) {
    // Check if we're running from compiled code or source
    const isCompiled = __filename.endsWith('.js');
    const isBun = typeof Bun !== 'undefined';
    this.workerPath = isCompiled
      ? path.join(__dirname, 'worker.js')
      : isBun
        ? path.join(__dirname, 'worker.ts')  // Bun can use .ts directly
        : path.join(__dirname.replace('/src', '/dist'), 'worker.js');

    this.timeout = options?.timeout || 30000;
  }

  async execute(
    typescript: string, 
    options?: { 
      typesPath?: string;
      userQuery?: string;
    }
  ): Promise<WorkflowJSON> {

    return new Promise((resolve, reject) => {
      const worker = new Worker(this.workerPath);
      
      const timer = setTimeout(() => {
        worker.terminate();
        reject(new Error('Script execution timed out'));
      }, this.timeout);

      worker.on('message', (output: WorkerOutput) => {
        clearTimeout(timer);
        worker.terminate();
        
        if (output.success && output.workflow) {
          resolve(output.workflow);
        } else {
          const error = output.error || { message: 'Unknown error' };
          reject(new Error(error.message));
        }
      });

      worker.on('error', (error) => {
        clearTimeout(timer);
        worker.terminate();
        reject(error);
      });

      const input: WorkerInput = {
        typescript,
        typesPath: options?.typesPath,
        userQuery: options?.userQuery
      };
      
      worker.postMessage(input);
    });
  }
}