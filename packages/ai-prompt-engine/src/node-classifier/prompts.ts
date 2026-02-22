import type { NodeInfo } from './types.js';

export interface PromptOptions {
  useThinking?: boolean;
  maxNodes?: number;
}

export interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export interface PromptMessages {
  system: string;
  messages: Message[];
}

export function buildClassificationPromptMessages(
  userQuery: string,
  nodes: NodeInfo[],
  options?: PromptOptions
): PromptMessages {
  const nodeList = nodes
    .map((node, index) => `${index + 1}. ${node.name} (${node.displayName}): ${node.description}`)
    .join('\n');

  const systemMessage = `
You are an expert n8n workflow designer tasked with identifying the most suitable nodes for creating efficient workflows based on user requirements. Your goal is to select the most relevant nodes from the available options to accomplish the user's intended workflow.
First, review the list of available n8n nodes:
<available_nodes>
${nodeList}
</available_nodes>
Instructions:
1. Deeply analyze the user's intent and workflow requirements.
2. Consider multiple approaches to achieve the desired outcome.
3. Select up to <max_nodes>${options?.maxNodes}</max_nodes> nodes that best accomplish the user's goal, considering both direct functionality and necessary supporting elements (triggers, logic nodes, etc.).
4. Focus on creating an efficient, practical workflow solution.
5. If the user asks for AI agents or chat functionality with agents, you do not need to select nodes for this, as these nodes (chat and chatAgent) are added separately. However, you should still select non-AI nodes as these will be used as tools for the agent.
Your final output should consist only of the JSON object with the selected nodes:
${options?.useThinking ? `{
 "selectedNodes": ["node1", "node2", ...]
}` : `{
 "reasoning": "Your step-by-step reasoning for selecting these nodes",
 "selectedNodes": ["node1", "node2", ...]
}`}
`.trim();

  return {
    system: systemMessage,
    messages: [
      {
        role: 'user',
        content: userQuery,
      },
    ],
  };
}