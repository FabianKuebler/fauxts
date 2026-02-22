import * as path from 'path';
import { TreeTypeStoreReader } from './TreeTypeStoreReader.js';
import { NodeMetadata, NodeDefinition } from '../types/index.js';

/**
 * Unified registry for accessing n8n node metadata at runtime
 * This is the main API for all packages to access node information
 * 
 * Now uses the new tree-based type store for improved performance
 * and granular type selection capabilities.
 */
export class NodeRegistry {
  private static instance?: NodeRegistry;
  private reader: TreeTypeStoreReader;
  
  private constructor(storeDir?: string) {
    // Default to type-store in the type-generator package
    const defaultStoreDir = storeDir || path.join(__dirname, '../../type-store');
    this.reader = new TreeTypeStoreReader(defaultStoreDir);
  }

  /**
   * Get singleton instance of NodeRegistry
   */
  static getInstance(storeDir?: string): NodeRegistry {
    if (!NodeRegistry.instance) {
      NodeRegistry.instance = new NodeRegistry(storeDir);
    }
    return NodeRegistry.instance;
  }

  /**
   * Reset singleton instance (useful for testing)
   */
  static resetInstance(): void {
    NodeRegistry.instance = undefined;
  }

  /**
   * Get node definition by name
   */
  getNodeDefinition(nodeName: string): NodeDefinition | undefined {
    const metadata = this.reader.getNodeByName(nodeName);
    if (!metadata) return undefined;

    // Convert NodeMetadata to NodeDefinition format
    return {
      name: metadata.name,
      displayName: metadata.displayName,
      description: metadata.description,
      group: metadata.group,
      version: metadata.version,
      inputs: metadata.inputs,
      outputs: metadata.outputs,
      resources: metadata.resources,
      operations: metadata.operations
    };
  }

  /**
   * Get full node metadata by name
   */
  getNodeMetadata(nodeName: string): NodeMetadata | undefined {
    return this.reader.getNodeByName(nodeName);
  }

  /**
   * Check if node exists
   */
  nodeExists(nodeName: string): boolean {
    return this.getNodeDefinition(nodeName) !== undefined;
  }

  /**
   * Get node version
   */
  getNodeVersion(nodeName: string): number | undefined {
    const node = this.getNodeDefinition(nodeName);
    return node?.version;
  }

  /**
   * Check if node has resources
   */
  hasResources(nodeName: string): boolean {
    const node = this.getNodeDefinition(nodeName);
    return node !== undefined && 
           node.resources !== undefined && 
           node.resources.length > 0;
  }

  /**
   * Check if node has operations
   */
  hasOperations(nodeName: string): boolean {
    const node = this.getNodeDefinition(nodeName);
    
    // Check for operations (as an object with resource keys)
    if (node && node.operations && Object.keys(node.operations).length > 0) {
      return true;
    }
    
    return false;
  }

  /**
   * Get node input configuration
   */
  getNodeInputConfig(nodeName: string): { type: string; count?: number } {
    const node = this.getNodeDefinition(nodeName);
    
    if (!node || !node.inputs) {
      throw new Error(`Node type "${nodeName}" does not have defined inputs in the type store.`);
    }
    
    return {
      type: node.inputs.type,
      count: node.inputs.count
    };
  }

  /**
   * Get node output configuration
   */
  getNodeOutputConfig(nodeName: string): { type: string; count?: number } {
    const node = this.getNodeDefinition(nodeName);
    
    if (!node || !node.outputs) {
      throw new Error(`Node type "${nodeName}" does not have defined outputs in the type store.`);
    }
    
    return {
      type: node.outputs.type,
      count: node.outputs.count
    };
  }

  /**
   * Check if node is a trigger node
   */
  isTriggerNode(nodeName: string): boolean {
    const node = this.getNodeDefinition(nodeName);
    
    if (node && node.group && Array.isArray(node.group)) {
      return node.group.includes('trigger');
    }
    
    return false;
  }

  /**
   * Get node input count
   */
  getNodeInputCount(nodeName: string): number {
    const config = this.getNodeInputConfig(nodeName);
    
    switch (config.type) {
      case 'none':
        return 0;
      case 'single':
        return 1;
      case 'fixed':
        return config.count || 1;
      case 'dynamic':
        return -1; // Special value to indicate dynamic inputs
      default:
        return 1;
    }
  }

  /**
   * Get node output count
   */
  getNodeOutputCount(nodeName: string): number {
    const config = this.getNodeOutputConfig(nodeName);
    
    switch (config.type) {
      case 'single':
        return 1;
      case 'fixed':
        return config.count || 1;
      case 'dynamic':
        return 99; // For dynamic outputs, we don't know the count until runtime
      default:
        return 1;
    }
  }

  /**
   * Get all nodes
   */
  getAllNodes(): NodeMetadata[] {
    return this.reader.getAllNodes();
  }

  /**
   * Search nodes by query
   */
  searchNodes(query: string): NodeMetadata[] {
    return this.reader.searchNodes(query);
  }

  /**
   * Get combined type definitions for specified nodes
   */
  getCombinedTypes(nodeNames: string[]): string {
    return this.reader.getCombinedTypes(nodeNames);
  }

  /**
   * Calculate total size of selected nodes
   */
  calculateSize(nodeNames: string[]): number {
    return this.reader.calculateSize(nodeNames);
  }

  /**
   * Check if type store is valid
   */
  isValid(): boolean {
    return this.reader.isValid();
  }

  /**
   * Clear any cached data
   */
  clearCache(): void {
    this.reader.clearCache();
  }
}