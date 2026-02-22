import type { NodeInfo, NodeOutput } from './types';
import { NodeRegistry } from '@fauxts/type-generator';

let _nodeRegistry: NodeRegistry | undefined;
function getNodeRegistry(): NodeRegistry {
  if (!_nodeRegistry) {
    _nodeRegistry = NodeRegistry.getInstance();
  }
  return _nodeRegistry;
}

export interface NodeTypeInfo {
  node: string;
  resource?: string;
  operation?: string;
}

export interface NodeCreationParams {
  path: string;
  args: any[];
  position: [number, number];
}

export class NodeFactory {
  private nodeCounter: Map<string, number> = new Map();

  generateNodeId(nodeType: string): string {
    const baseId = nodeType.charAt(0).toUpperCase() + nodeType.slice(1);
    const counter = (this.nodeCounter.get(baseId) || 0) + 1;
    this.nodeCounter.set(baseId, counter);
    return `${baseId}${counter}`;
  }

  parseNodePath(path: string): NodeTypeInfo {
    const parts = path.split('.');
    const node = parts[0] || '';

    if (parts.length === 1) {
      return { node };
    } else if (parts.length === 2) {
      return { node, operation: parts[1] || undefined };
    } else {
      return {
        node,
        resource: parts[1] || undefined,
        operation: parts[parts.length - 1] || undefined
      };
    }
  }

  createNode(params: NodeCreationParams): NodeInfo {
    const { path, args, position } = params;
    
    // Parse the node path to extract node type information
    const typeInfo = this.parseNodePath(path);
    
    // Validate that the node exists
    if (!getNodeRegistry().nodeExists(typeInfo.node)) {
      throw new Error(
        `Node type "${typeInfo.node}" not found in type store. ` +
        `Make sure this is a valid n8n node type.`
      );
    }
    
    // Determine if this is a trigger node and parse arguments accordingly
    const isTrigger = getNodeRegistry().isTriggerNode(typeInfo.node);
    const nodeParams: any = isTrigger ? args[0] : (args[1] || {});
    
    // Generate node ID and type
    const nodeType = `n8n-nodes-base.${typeInfo.node}`;
    const nodeId = this.generateNodeId(typeInfo.node);

    // Process parameters
    const parameters = this.processParameters(nodeParams, typeInfo);

    return {
      id: nodeId,
      type: nodeType,
      position,
      parameters,
      typeInfo
    };
  }

  private processParameters(params: any, typeInfo: NodeTypeInfo): any {
    const processed: any = { ...params };

    // Only add resource/operation if the node actually has them as properties
    if (typeInfo.resource && getNodeRegistry().hasResources(typeInfo.node)) {
      processed.resource = typeInfo.resource;
    }
    if (typeInfo.operation && getNodeRegistry().hasOperations(typeInfo.node)) {
      processed.operation = typeInfo.operation;
    }

    return this.convertExpressions(processed);
  }

  private convertExpressions(obj: any): any {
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

  getNodeVersion(nodeType: string): number | undefined {
    // Extract base name from full node type (e.g., "n8n-nodes-base.slack" -> "slack")
    const baseName = nodeType.split('.').pop();
    if (!baseName) return undefined;

    return getNodeRegistry().getNodeVersion(baseName);
  }

  determineOutputPorts(path: string, params: any): number {
    const typeInfo = this.parseNodePath(path);
    // TODO: Special handling for switch node based on params
    // if (typeInfo.node === 'switch') {
    //   const cases = params.cases || {};
    //   const caseCount = Object.keys(cases).length;
    //   return caseCount + 1; // cases + default
    // }

    return getNodeRegistry().getNodeOutputCount(typeInfo.node);
  }

  parseArguments(path: string, args: any[]): {
    input: NodeOutput | NodeOutput[] | null;
    params: any;
  } {
    const typeInfo = this.parseNodePath(path);
    const isTrigger = getNodeRegistry().isTriggerNode(typeInfo.node);
    
    return {
      input: isTrigger ? null : args[0],
      params: isTrigger ? args[0] : (args[1] || {})
    };
  }
}