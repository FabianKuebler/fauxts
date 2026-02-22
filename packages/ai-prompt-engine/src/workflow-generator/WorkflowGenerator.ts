import { llm, type StreamPipe, type ReasoningLevel, type VerbosityLevel } from '@fauxts/llm';
import { NodeClassifier } from '../node-classifier/index.js';
import type { NodeInfo } from '../node-classifier/index.js';
import { traceManager } from '@fauxts/tracing';
import { buildWorkflowGenerationPromptMessages } from './prompts.js';
import type { GenerationResult } from './types.js';
import { NodeRegistry, TypeStoreNode } from '@fauxts/type-generator';

export interface GenerationSettings {
  classificationReasoning?: ReasoningLevel;
  codegenReasoning?: ReasoningLevel;
  codegenVerbosity?: VerbosityLevel;
}

export class WorkflowGenerator {
  private nodeClassifier: NodeClassifier;
  private nodeRegistry: NodeRegistry;

  constructor() {
    this.nodeClassifier = new NodeClassifier();
    this.nodeRegistry = NodeRegistry.getInstance();
  }

  async generateWorkflow(userQuery: string, pipe?: StreamPipe, settings?: GenerationSettings): Promise<GenerationResult> {
    // Step 1: Load all available nodes
    const allNodeMetadata = this.nodeRegistry.getAllNodes();
    const allNodes: NodeInfo[] = allNodeMetadata.map(node => ({
      name: node.name,
      displayName: node.displayName,
      description: node.description,
    }));

    // Step 2: Classify which nodes are needed
    pipe?.write({ type: 'stage', stage: 'classification', status: 'start' });
    const classificationResult = await this.nodeClassifier.classifyNodes(
      userQuery,
      allNodes,
      { useThinking: true, maxNodes: 15, reasoning: settings?.classificationReasoning, pipe }
    );
    pipe?.write({ type: 'stage', stage: 'classification', status: 'complete', data: classificationResult.selectedNodes });

    // Step 3: Load type definitions for selected nodes
    const nodeTypes = this.nodeRegistry.getCombinedTypes(classificationResult.selectedNodes);

    // Step 4: Build the messages for TypeScript generation
    const promptData = buildWorkflowGenerationPromptMessages(userQuery, nodeTypes, classificationResult.reasoning);

    // Step 5: Generate TypeScript code
    pipe?.write({ type: 'stage', stage: 'codegen', status: 'start' });
    const response = await llm.createMessage({
      type: 'intelligent',
      reasoning: settings?.codegenReasoning ?? 'low',
      verbosity: settings?.codegenVerbosity,
      messages: [
        { role: 'system', content: promptData.system },
        ...promptData.messages
      ],
      pipe,
    });

    traceManager.trace('TypeScript system prompt', promptData.system);
    traceManager.trace('generated TypeScript', response.content);

    pipe?.write({ type: 'stage', stage: 'codegen', status: 'complete' });

    // Extract TypeScript code from response
    const typescript = this.extractTypeScriptCode(response.content);

    return {
      typescript,
      selectedNodes: classificationResult.selectedNodes,
      reasoning: response.thinking || classificationResult.reasoning,
    };
  }


  private extractTypeScriptCode(response: string): string {
    // Extract code from markdown code block
    const codeMatch = response.match(/```typescript\s*([\s\S]*?)\s*```/);
    let code = codeMatch?.[1]?.trim() ?? response.trim();

    // Strip LLM planning/thinking artifacts that may appear inside the code block
    // (e.g. <workflow_planning>...</workflow_planning>)
    code = code.replace(/<workflow_planning>[\s\S]*?<\/workflow_planning>/g, '').trim();

    return code;
  }
}
