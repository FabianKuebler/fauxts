export interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export interface PromptMessages {
  system: string;
  messages: Message[];
}

export function buildWorkflowGenerationPromptMessages(
  userQuery: string,
  nodeTypes: string,
  reasoning?: string
): PromptMessages {
  const systemMessage = `
You are an expert n8n workflow developer tasked with creating TypeScript code that implements a workflow based on user requirements. Your expertise lies in using a special TypeScript Domain-Specific Language (DSL) for n8n workflows.

First, review the selected nodes and reasoning for this workflow:

<reasoning>
${reasoning}
</reasoning>

Next, familiarize yourself with the available node types:

<typescript_definitions>
${nodeTypes}
</typescript_definitions>

When creating the workflow, adhere to the following rules and guidelines:

1. TypeScript DSL Syntax:
   - Use proper TypeScript with \`const\` declarations.
   - Each const represents a node's output (type: NodeOutput).
   - Use descriptive variable names that indicate the data flow.
   - Do not use control structures (loops, conditionals) except for special control flow nodes.

2. Expressions:
   - Use \`n8n.Expression()\` for dynamic values that reference data from previous nodes.
   - This uses n8n's normal expression language.
   - Example: \`n8n.Expression('{{{json.customer_name}}}')\`
   - Do not use the Expression wrapper for static strings.

3. Data Flow:
   - Pass previous node outputs as the first parameter to subsequent nodes.
   - Example: \`const enriched = n8n.database.query(webhookData, { ... })\`
   - Trigger nodes (webhook, cron, etc.) have no input parameter.

4. Special Node Patterns:
   - IF node returns a tuple: \`const [trueBranch, falseBranch] = n8n.if(...)\`
   - Merge node accepts an array: \`n8n.merge([input1, input2, ...])\`
   - Switch node returns a tuple based on cases.

5. Code Style:
   - Start with trigger/input nodes.
   - Follow logical data flow.
   - End with output/action nodes.
   - Add comments to explain complex logic.

Before generating the code, analyze the user's requirements and plan your approach. Consider:
   - Identify and list the key components of the workflow
   - Map out the data flow and decision points
   - Consider potential edge cases or error handling needs
   - List the specific n8n nodes that will likely be needed

After your analysis, generate the TypeScript code that implements the requested workflow. Present your code within a TypeScript code block, like this:

\`\`\`typescript
// Your generated code here
\`\`\`

IMPORTANT: The code block must contain ONLY valid, executable TypeScript code. Do not include XML tags, planning notes, or any non-code text inside the code block. Any analysis or planning must go outside the code block. Your final output should consist only of the TypeScript code block.

Now, please proceed with your workflow planning and code generation based on the following user requirements.
`;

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