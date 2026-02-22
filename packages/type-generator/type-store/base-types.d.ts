/**
 * Represents the output from an n8n node that can be passed to other nodes
 */
export interface NodeOutput { }

/**
 * Represents an n8n expression that will be evaluated at runtime
 * @example n8n.Expression('{{$json.customer_name}}')
 */
export interface Expression { }

/**
 * Represents a tool that can be used by AI agents
 */
export interface Tool {
    /** The input connection point for this tool */
    readonly input: NodeOutput;
}

export namespace n8n {
    /**
     * Creates an n8n expression that will be evaluated at runtime
     * @param expr The expression string using n8n syntax
     * @returns An Expression object
     * @example n8n.Expression('Hello {{$json.name}}')
     */
    export function Expression(expr: string): Expression;

    /**
     * Creates a new tool for AI agents
     * 
     * Tools can consist of a single node or a sequence of nodes for more complex tasks. The output of the last node is used as the tool's output.
     * 
     * @example 
     * const webhook = n8n.webhook({ path: '/assistant' })
     * const searchTool = n8n.newTool({ name: 'web_search' })
     * const result = n8n.httpRequest(searchTool.input, { url: '...' })
     * const agent = n8n.agent(webhook, { tools: [searchTool] })
     */
    export function newTool(params?: {
        /** The name of the tool */
        name?: string;
        /** A description of what the tool does */
        description?: string;
    }): Tool;

    /**
     * Creates an AI agent that can use tools to accomplish tasks
     * @example
     * const spotifyTool = n8n.newTool({ name: 'music_search' })
     * const tracks = n8n.spotify.track.search(spotifyTool.input, { query: n8n.Expression('{{$json.query}}') })
     * const agent = n8n.agent(webhook, { tools: [spotifyTool] })
     */
    export function agent(input: NodeOutput, params: {
        /** Array of tools the agent can use during conversation */
        tools: Tool[];
        /** Optional system prompt to define agent behavior and capabilities */
        prompt?: string;
    }): NodeOutput;

    /**
     * Creates AI agent with a chat interface. The agent can use tools.
     * @example
     * const spotifyTool = n8n.newTool({ name: 'music_search' })
     * const tracks = n8n.spotify.track.search(spotifyTool.input, { query: n8n.Expression('{{$json.query}}') })
     * const chatBot = n8n.chatAgent({ tools: [spotifyTool] })
     */
    export function chatAgent(params: {
        /** Array of tools the agent can use in conversations */
        tools: Tool[];
    }): NodeOutput;

}