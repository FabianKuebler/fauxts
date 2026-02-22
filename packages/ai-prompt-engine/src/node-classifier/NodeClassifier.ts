import { llm, type StreamPipe, type ReasoningLevel } from '@fauxts/llm';
import { traceManager } from '@fauxts/tracing';
import { buildClassificationPromptMessages } from './prompts.js';
import type { NodeInfo, ClassificationResult } from './types.js';
import { parse } from 'path';

export class NodeClassifier {

  async classifyNodes(
    userQuery: string,
    nodes: NodeInfo[],
    options?: {
      useThinking?: boolean;
      maxNodes?: number;
      reasoning?: ReasoningLevel;
      pipe?: StreamPipe;
    }
  ): Promise<ClassificationResult> {
    const promptData = buildClassificationPromptMessages(userQuery, nodes, options);

    const response = await llm.createMessage({
      type: 'balanced',
      reasoning: options?.reasoning ?? 'low',
      messages: [
        { role: 'system', content: promptData.system },
        ...promptData.messages
      ],
      pipe: options?.pipe,
    });

    traceManager.trace('CLASSIFICATION - system', promptData.system);
    traceManager.trace('CLASSIFICATION - messages', promptData.messages);

    const responseData = this.parseResponse(response.content);
    if (options?.useThinking && response.thinking) {
      responseData.reasoning = response.thinking;
    }

    traceManager.trace('CLASSIFICATION - reasoning', responseData.reasoning);
    traceManager.trace('CLASSIFICATION - nodes', responseData.selectedNodes);

    return responseData;
  }

  private parseResponse(responseText: string): ClassificationResult {
    try {
      // Extract JSON from the response
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      return {
        selectedNodes: parsed.selectedNodes || [],
        reasoning: parsed.reasoning,
      };
    } catch (error) {
      throw new Error(`Failed to parse Claude response: ${error}`);
    }
  }

  async classifyNodesBatch(
    userQuery: string,
    allNodes: NodeInfo[],
    batchSize: number = 50
  ): Promise<ClassificationResult> {
    const results: string[] = [];
    const reasonings: string[] = [];

    // Process nodes in batches
    for (let i = 0; i < allNodes.length; i += batchSize) {
      const batch = allNodes.slice(i, i + batchSize);
      const batchResult = await this.classifyNodes(userQuery, batch, {
        useThinking: true,
      });

      results.push(...batchResult.selectedNodes);
      if (batchResult.reasoning) {
        reasonings.push(batchResult.reasoning);
      }
    }

    // If we had multiple batches, do a final classification on the combined results
    if (allNodes.length > batchSize) {
      const selectedNodeInfos = allNodes.filter(node =>
        results.includes(node.name)
      );

      return this.classifyNodes(userQuery, selectedNodeInfos, {
        useThinking: true,
      });
    }

    return {
      selectedNodes: results,
      reasoning: reasonings.join(' '),
    };
  }
}
