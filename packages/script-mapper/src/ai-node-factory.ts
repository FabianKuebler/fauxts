import type { NodeInfo } from './types';

export class AiNodeFactory {
  private nodeCounter: Map<string, number> = new Map();

  createNode(type: string, params: any, isTrigger: boolean = false): NodeInfo {
    // Extract node name from full type
    const nodeName = this.extractNodeName(type);
    
    // Generate unique ID
    const nodeId = this.generateNodeId(nodeName);
    
    // Process parameters (convert Expression objects)
    const processedParams = this.processParameters(params);
    
    // Create NodeInfo
    const nodeInfo: NodeInfo = {
      id: nodeId,
      type,
      position: [0, 0], // AI nodes always at [0, 0]
      parameters: processedParams,
      typeInfo: {
        node: type // Store full type as node
      }
    };
    
    // Add type version if applicable
    const typeVersion = this.getTypeVersion(type);
    if (typeVersion !== undefined) {
      // We'll add typeVersion to the workflow node during JSON generation
      // Store it in typeInfo for now
      (nodeInfo as any).typeVersion = typeVersion;
    }
    
    return nodeInfo;
  }

  private generateNodeId(nodeName: string): string {
    // Capitalize first letter for ID
    const baseId = nodeName.charAt(0).toUpperCase() + nodeName.slice(1);
    const counter = (this.nodeCounter.get(baseId) || 0) + 1;
    this.nodeCounter.set(baseId, counter);
    return `${baseId}${counter}`;
  }

  private extractNodeName(fullType: string): string {
    // Extract the last part after the last dot
    // @n8n/n8n-nodes-langchain.agent -> agent
    const parts = fullType.split('.');
    const lastPart = parts[parts.length - 1] || fullType;
    
    // Handle special cases for better naming
    switch (lastPart) {
      case 'lmChatOpenAi':
        return 'lmChatOpenAi';
      case 'memoryBufferWindow':
        return 'memoryBufferWindow';
      case 'toolWorkflow':
        return 'toolWorkflow';
      case 'chatTrigger':
        return 'chatTrigger';
      default:
        return lastPart;
    }
  }

  private processParameters(params: any): any {
    return this.convertExpressions(params);
  }

  private convertExpressions(obj: any): any {
    // Convert Expression objects to n8n expression strings
    if (obj && typeof obj === 'object' && obj.__n8nExpression === true) {
      return `=${obj.value}`;
    }

    if (Array.isArray(obj)) {
      return obj.map(item => this.convertExpressions(item));
    }

    if (obj && typeof obj === 'object') {
      const result: any = {};
      for (const [key, value] of Object.entries(obj)) {
        result[key] = this.convertExpressions(value);
      }
      return result;
    }

    return obj;
  }

  private getTypeVersion(nodeType: string): number | undefined {
    // Return specific versions for AI nodes that need them
    if (nodeType === '@n8n/n8n-nodes-langchain.agent') {
      return 2;
    }
    // Add other node versions as needed
    return undefined;
  }
}