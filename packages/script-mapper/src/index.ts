export * from './types';
export * from './proxy';
export * from './executor';
// NodeRegistry is now exported from @fauxts/type-generator
export * from './node-factory';
export * from './ai-node-factory';
export * from './connection-manager';
export * from './layout-engine';
export * from './workflow-context';
export * from './tool-context';

import { ScriptExecutor } from './executor';
import type { WorkflowJSON } from './types';

export interface ScriptMapperOptions {
  timeout?: number;
  typesPath?: string;
}

export class ScriptMapper {
  private executor: ScriptExecutor;
  private options: ScriptMapperOptions;

  constructor(options?: ScriptMapperOptions) {
    this.options = options || {};
    this.executor = new ScriptExecutor({ 
      timeout: this.options.timeout 
    });
  }

  async mapToWorkflow(script: string, userQuery?: string): Promise<WorkflowJSON> {
    return this.executor.execute(script, {
      typesPath: this.options.typesPath,
      userQuery
    });
  }
}