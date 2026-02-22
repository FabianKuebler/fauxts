import type { NodeInfo, NodeOutput, WorkflowJSON, WorkflowNode, Tool } from './types';
import { NodeFactory } from './node-factory';
import { AiNodeFactory } from './ai-node-factory';
import { ConnectionManager } from './connection-manager';
import { LayoutEngine } from './layout-engine';
import { NodeRegistry } from '@fauxts/type-generator';
import type { ToolContext } from './tool-context';

export interface WorkflowMetadata {
  id?: string;
  name?: string;
  userQuery?: string;
  createdAt?: Date;
}

export class WorkflowContext {
  private nodes: Map<string, NodeInfo> = new Map();
  private connectionManager: ConnectionManager;
  private layoutEngine: LayoutEngine;
  private nodeFactory: NodeFactory;
  private aiNodeFactory: AiNodeFactory;
  private metadata: WorkflowMetadata;

  constructor(metadata?: WorkflowMetadata) {
    this.nodeFactory = new NodeFactory();
    this.aiNodeFactory = new AiNodeFactory();
    this.connectionManager = new ConnectionManager();
    this.layoutEngine = new LayoutEngine();
    this.metadata = metadata || {};
  }

  setMetadata(metadata: Partial<WorkflowMetadata>): void {
    this.metadata = { ...this.metadata, ...metadata };
  }

  getMetadata(): WorkflowMetadata {
    return { ...this.metadata };
  }

  createNode(path: string, args: any[]): NodeOutput | NodeOutput[] {
    const position: [number, number] = [0, 0];

    // Create the node using NodeFactory
    const nodeInfo = this.nodeFactory.createNode({
      path,
      args,
      position
    });

    // Add node to our collection
    this.nodes.set(nodeInfo.id, nodeInfo);

    // Parse arguments to get input
    const { input } = this.nodeFactory.parseArguments(path, args);

    // Handle connections if there's input
    if (input) {
      const expectedInputCount = NodeRegistry.getInstance().getNodeInputCount(nodeInfo.typeInfo.node);

      if (Array.isArray(input)) {
        if (expectedInputCount === 1) {
          // If node expects single input but got an array, only use the first element
          console.warn(`Node "${nodeInfo.typeInfo.node}" expects a single input but received an array. Using only the first element.`);
          if (input.length > 0) {
            const firstInput = input[0];
            if (firstInput) {
              this.connectionManager.addConnection(firstInput, nodeInfo.id, 0);
            }
          }
        } else {
          // If node accepts dynamic or multiple inputs, process all array elements
          input.forEach((inp, index) => {
            // This is a hack to handle cases where the llm does not take into account
            // that a node returns an array of outputs, e.g. webhook.
            inp = Array.isArray(inp) ? inp[0] : inp;

            this.connectionManager.addConnection(inp, nodeInfo.id, index);
          });
        }
      } else {
        this.connectionManager.addConnection(input, nodeInfo.id, 0);
      }
    }

    // Determine output ports
    const outputPorts = this.nodeFactory.determineOutputPorts(path, args[1] || {});

    // Return NodeOutput reference(s)
    if (outputPorts === 1) {
      return { nodeId: nodeInfo.id, portIndex: 0, context: this };
    } else {
      return Array.from({ length: outputPorts }, (_, index) => ({
        nodeId: nodeInfo.id,
        portIndex: index,
        context: this
      }));
    }
  }

  getNode(nodeId: string): NodeInfo | undefined {
    return this.nodes.get(nodeId);
  }

  getAllNodes(): Map<string, NodeInfo> {
    return new Map(this.nodes);
  }

  hasNode(nodeId: string): boolean {
    return this.nodes.has(nodeId);
  }

  autoLayout(): void {
    const connections = this.connectionManager.getConnections();
    this.layoutEngine.autoLayout(this.nodes, connections);
  }

  toWorkflowJSON(): WorkflowJSON {
    const nodes: WorkflowNode[] = Array.from(this.nodes.values()).map(node => {
      const workflowNode: WorkflowNode = {
        name: node.id,
        type: node.type,
        position: node.position,
        parameters: node.parameters
      };

      // Add version information if available
      const version = this.nodeFactory.getNodeVersion(node.type);
      if (version !== undefined) {
        workflowNode.typeVersion = version;
      }
      
      // Check for AI node typeVersion
      if ((node as any).typeVersion !== undefined) {
        workflowNode.typeVersion = (node as any).typeVersion;
      }

      return workflowNode;
    });

    const connections = this.connectionManager.toWorkflowConnections();

    const workflow: WorkflowJSON = { nodes, connections };

    // Add metadata if available
    if (this.metadata.userQuery) {
      workflow.meta = {
        userQuery: this.metadata.userQuery
      };
    }

    return workflow;
  }

  getWorkflow(): WorkflowJSON {
    return this.toWorkflowJSON();
  }

  private toolCounter = 0;

  createTool(params?: { name?: string; description?: string }): Tool {
    // Create a new ToolContext for this tool
    // Import dynamically to avoid circular dependency
    const { ToolContext } = require('./tool-context');
    const toolContext = new ToolContext(params?.name, params?.description);
    
    // Generate a unique tool entry ID
    const toolEntryId = `tool_entry_${++this.toolCounter}`;
    toolContext.setEntryNodeId(toolEntryId);
    
    // Create a special NodeOutput that serves as the tool's input
    const toolInput: NodeOutput = {
      nodeId: toolEntryId,
      portIndex: 0,
      context: toolContext
    };
    
    // Return the Tool object
    return {
      input: toolInput
    };
  }

  createAgent(input: NodeOutput, params: { tools: Tool[]; prompt?: string; options?: any }): NodeOutput {
    // Create the agent node using AiNodeFactory
    const agentNodeInfo = this.aiNodeFactory.createNode(
      '@n8n/n8n-nodes-langchain.agent',
      {
        promptType: params.prompt ? 'define' : 'define',
        text: params.prompt || 'Test',
        options: params.options || {}
      }
    );
    this.nodes.set(agentNodeInfo.id, agentNodeInfo);
    const agentNode: NodeOutput = {
      nodeId: agentNodeInfo.id,
      portIndex: 0,
      context: this
    };
    
    // Connect the input to the agent
    this.connectionManager.addConnection(input, agentNodeInfo.id, 0);
    
    // Create default LLM node
    const llmNodeInfo = this.aiNodeFactory.createNode(
      '@n8n/n8n-nodes-langchain.lmChatOpenAi',
      {
        model: {
          __rl: true,
          mode: 'list',
          value: 'gpt-4-1106-preview'
        }
      }
    );
    this.nodes.set(llmNodeInfo.id, llmNodeInfo);
    const llmNode: NodeOutput = {
      nodeId: llmNodeInfo.id,
      portIndex: 0,
      context: this
    };
    
    // Connect LLM to agent via ai_languageModel connection
    this.connectionManager.addConnection(
      llmNode,
      agentNodeInfo.id,
      0,
      'ai_languageModel'
    );
    
    // Create default memory node
    const memoryNodeInfo = this.aiNodeFactory.createNode(
      '@n8n/n8n-nodes-langchain.memoryBufferWindow',
      {
        sessionIdType: 'customKey',
        sessionKey: '={{ $json.chatId }}',
        contextWindowLength: 10
      }
    );
    this.nodes.set(memoryNodeInfo.id, memoryNodeInfo);
    const memoryNode: NodeOutput = {
      nodeId: memoryNodeInfo.id,
      portIndex: 0,
      context: this
    };
    
    // Connect memory to agent via ai_memory connection
    this.connectionManager.addConnection(
      memoryNode,
      agentNodeInfo.id,
      0,
      'ai_memory'
    );
    
    // Process and connect tools
    params.tools.forEach(tool => {
      this.processTool(tool, agentNodeInfo.id);
    });
    
    return agentNode;
  }

  createChatAgent(params: { tools: Tool[]; prompt?: string; options?: any }): NodeOutput {
    // Create chat trigger node using AiNodeFactory
    const chatTriggerInfo = this.aiNodeFactory.createNode(
      '@n8n/n8n-nodes-langchain.chatTrigger',
      {
        webhookId: 'e736b73f-48f2-4de4-8a60-c056c1fdb7c8',
        public: true,
        chatId: 'e736b73f-48f2-4de4-8a60-c056c1fdb7c8',
        isPublic: true
      },
      true // isTrigger
    );
    this.nodes.set(chatTriggerInfo.id, chatTriggerInfo);
    const chatTrigger: NodeOutput = {
      nodeId: chatTriggerInfo.id,
      portIndex: 0,
      context: this
    };
    
    // Use createAgent with chat trigger as input
    return this.createAgent(chatTrigger, { tools: params.tools, prompt: params.prompt, options: params.options });
  }
  
  private processTool(tool: Tool, agentNodeId: string): void {
    const toolContext = tool.input.context as ToolContext;
    
    // Check if the tool has any nodes
    if (toolContext.hasZeroNodes()) {
      // Empty tool - skip
      console.warn(`Tool "${toolContext.getToolName()}" has no nodes`);
      return;
    }
    
    // Check if this is a single-node or multi-node tool
    if (toolContext.hasOneNode()) {
      // Single node tool - create the tool version directly
      const entryNode = toolContext.getEntryNode();
      
      if (entryNode) {
        // Convert regular node to tool version
        const toolType = this.getToolNodeType(entryNode.type);
        
        // Create the tool node using AiNodeFactory (bypasses registry validation)
        const toolNodeInfo = this.aiNodeFactory.createNode(
          toolType,
          entryNode.parameters
        );
        this.nodes.set(toolNodeInfo.id, toolNodeInfo);
        const toolNode: NodeOutput = {
          nodeId: toolNodeInfo.id,
          portIndex: 0,
          context: this
        };
        
        // Connect tool to agent via ai_tool connection
        this.connectionManager.addConnection(
          toolNode,
          agentNodeId,
          0,
          'ai_tool'
        );
      }
    } else {
      // Multi-node tool - create toolWorkflow node
      const workflowJson = toolContext.generateToolWorkflowJSON();
      
      const toolWorkflowInfo = this.aiNodeFactory.createNode(
        '@n8n/n8n-nodes-langchain.toolWorkflow',
        {
          source: 'parameter',
          workflowJson: JSON.stringify(workflowJson),
          name: toolContext.getToolName(),
          description: toolContext.getToolDescription()
        }
      );
      this.nodes.set(toolWorkflowInfo.id, toolWorkflowInfo);
      const toolWorkflowNode: NodeOutput = {
        nodeId: toolWorkflowInfo.id,
        portIndex: 0,
        context: this
      };
      
      // Connect workflow tool to agent via ai_tool connection
      this.connectionManager.addConnection(
        toolWorkflowNode,
        agentNodeId,
        0,
        'ai_tool'
      );
    }
  }
  
  private getToolNodeType(nodeType: string): string {       
    // Convert regular node types to their tool versions
    // Example: 'n8n-nodes-base.spotify' -> 'n8n-nodes-base.spotifyTool'
    if (nodeType.includes('.')) {
      const parts = nodeType.split('.');
      const lastPart = parts[parts.length - 1];
      if (!lastPart.endsWith('Tool')) {
        parts[parts.length - 1] = lastPart + 'Tool';
        return parts.join('.');
      }
    }
    return nodeType;
  }

  clear(): void {
    this.nodes.clear();
    this.connectionManager.clear();
  }
}