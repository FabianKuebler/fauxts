import type { NodeInfo, WorkflowJSON, WorkflowNode } from './types';
import { WorkflowContext } from './workflow-context';

export class ToolContext extends WorkflowContext {
  private toolName: string;
  private toolDescription: string;
  private entryNodeId: string | null = null;

  constructor(toolName?: string, toolDescription?: string) {
    super();
    this.toolName = toolName || 'Tool';
    this.toolDescription = toolDescription || 'A tool for AI agents';
  }

  getToolName(): string {
    return this.toolName;
  }

  getToolDescription(): string {
    return this.toolDescription;
  }

  setEntryNodeId(nodeId: string): void {
    if (!this.entryNodeId) {
      this.entryNodeId = nodeId;
    }
  }

  getEntryNodeId(): string | null {
    return this.entryNodeId;
  }

  hasOneNode(): boolean {
    return this.getAllNodes().size === 1;
  }
  
  hasZeroNodes(): boolean {
    return this.getAllNodes().size === 0;
  }

  getEntryNode(): NodeInfo | undefined {
    // Try to get the node with the entry ID
    if (this.entryNodeId) {
      const entryNode = this.getAllNodes().get(this.entryNodeId);
      if (entryNode) {
        return entryNode;
      }
    }
    
    // Fallback to first node if entry not found or not set
    const nodes = Array.from(this.getAllNodes().values());
    return nodes.length > 0 ? nodes[0] : undefined;
  }

  /**
   * Generate workflow JSON for this tool
   * Used when creating a toolWorkflow node for multi-node tools
   */
  generateToolWorkflowJSON(): WorkflowJSON {
    const baseWorkflow = this.getWorkflow();
    
    // Add Execute Workflow trigger as the first node
    const triggerNode: WorkflowNode = {
      name: 'ExecuteWorkflowTrigger',
      type: '@n8n/n8n-nodes-langchain.executeWorkflowTrigger',
      position: [0, 0],
      parameters: {}
    };

    // Add trigger node at the beginning
    baseWorkflow.nodes.unshift(triggerNode);
    
    // Replace connections from the tool entry placeholder with connections from ExecuteWorkflowTrigger
    const toolEntryId = this.getEntryNodeId();
    if (toolEntryId && baseWorkflow.connections[toolEntryId]) {
      // Move connections from tool_entry_X to ExecuteWorkflowTrigger
      baseWorkflow.connections['ExecuteWorkflowTrigger'] = baseWorkflow.connections[toolEntryId];
      
      // Remove the placeholder connections
      delete baseWorkflow.connections[toolEntryId];
    }
    
    return baseWorkflow;
  }
}