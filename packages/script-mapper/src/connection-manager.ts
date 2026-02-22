import type { Connection, NodeInfo, NodeOutput, WorkflowConnection } from './types';

export class ConnectionManager {
  private connections: Map<string, Connection[]> = new Map();

  addConnection(from: NodeOutput | NodeInfo, toNodeId: string, port: number = 0, connectionType: string = 'main'): void {
    const connection: Connection = {
      outputType: connectionType,
      outputPort: 'portIndex' in from ? from.portIndex : 0,
      targetNode: toNodeId,
      targetPort: port
    };

    // Type guard to determine which type we have
    const nodeId = 'nodeId' in from ? from.nodeId : from.id;
    if (!this.connections.has(nodeId)) {
      this.connections.set(nodeId, []);
    }
    
    this.connections.get(nodeId)!.push(connection);
  }

  getConnections(): Map<string, Connection[]> {
    return new Map(this.connections);
  }

  getConnectionsFrom(nodeId: string): Connection[] {
    return this.connections.get(nodeId) || [];
  }

  hasConnectionsFrom(nodeId: string): boolean {
    return this.connections.has(nodeId) && this.connections.get(nodeId)!.length > 0;
  }

  toWorkflowConnections(): Record<string, { main?: WorkflowConnection[][], ai_tool?: WorkflowConnection[][], ai_languageModel?: WorkflowConnection[][], ai_memory?: WorkflowConnection[][] }> {
    const workflowConnections: Record<string, { main?: WorkflowConnection[][], ai_tool?: WorkflowConnection[][], ai_languageModel?: WorkflowConnection[][], ai_memory?: WorkflowConnection[][] }> = {};

    this.connections.forEach((conns, fromNode) => {
      if (!workflowConnections[fromNode]) {
        workflowConnections[fromNode] = {};
      }

      conns.forEach(conn => {
        const fromNodeConnections = workflowConnections[fromNode];
        if (!fromNodeConnections) return;

        // Ensure the connection type object exists
        const connType = conn.outputType as 'main' | 'ai_tool' | 'ai_languageModel' | 'ai_memory';
        if (!fromNodeConnections[connType]) {
          fromNodeConnections[connType] = [];
        }

        // Ensure the output port array exists
        if (!fromNodeConnections[connType]![conn.outputPort]) {
          fromNodeConnections[connType]![conn.outputPort] = [];
        }

        const outputPortArray = fromNodeConnections[connType]![conn.outputPort];
        if (outputPortArray) {
          outputPortArray.push({
            node: conn.targetNode,
            type: conn.outputType,
            index: conn.targetPort
          });
        }
      });
    });

    return workflowConnections;
  }

  clear(): void {
    this.connections.clear();
  }

  getNodeInputs(nodeId: string): Array<{ from: string; port: number }> {
    const inputs: Array<{ from: string; port: number }> = [];
    
    this.connections.forEach((conns, fromNode) => {
      conns.forEach(conn => {
        if (conn.targetNode === nodeId) {
          inputs.push({
            from: fromNode,
            port: conn.targetPort
          });
        }
      });
    });
    
    return inputs;
  }

  getAllTargetNodes(): Set<string> {
    const targets = new Set<string>();
    
    this.connections.forEach(conns => {
      conns.forEach(conn => {
        targets.add(conn.targetNode);
      });
    });
    
    return targets;
  }

  getAllSourceNodes(): Set<string> {
    return new Set(this.connections.keys());
  }
}