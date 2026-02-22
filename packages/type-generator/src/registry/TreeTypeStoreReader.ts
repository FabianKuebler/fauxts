import * as fs from 'fs';
import * as path from 'path';
import { TreeCompiler } from '../generation/TreeCompiler.js';
import { TreeStoreIndex } from '../generation/TypeStoreGenerator.js';
import { NodeMetadata } from '../types/index.js';

/**
 * Read-only access to the tree-based type store
 * This replaces the old TypeStoreReader for the new tree structure
 */
export class TreeTypeStoreReader {
  private compiler: TreeCompiler;
  private storeDir: string;
  private index?: TreeStoreIndex;

  constructor(storeDir: string = './type-store') {
    this.storeDir = storeDir;
    this.compiler = new TreeCompiler(storeDir);
  }

  private loadIndex(): TreeStoreIndex {
    if (!this.index) {
      const indexPath = path.join(this.storeDir, 'index.json');
      if (!fs.existsSync(indexPath)) {
        throw new Error(`Type store index not found at ${indexPath}. Run type generation first.`);
      }
      this.index = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
    }
    return this.index;
  }

  /**
   * Get all node metadata
   */
  getAllNodes(): NodeMetadata[] {
    const index = this.loadIndex();
    
    // Convert tree nodes to NodeMetadata format
    return index.nodes.map(node => ({
      name: node.name,
      displayName: node.displayName,
      description: node._description,
      file: `${node.name}.d.ts`, // Virtual filename for compatibility
      size: 0, // Size is not tracked in tree structure
      keywords: this.extractKeywords(node),
      resources: node._metadata.resources || [],
      operations: node._metadata.operations || {},
      version: node._metadata.version || 1,
      inputs: node._metadata.inputs,
      outputs: node._metadata.outputs,
      group: node._metadata.group
    }));
  }

  /**
   * Get node metadata by name
   */
  getNodeByName(nodeName: string): NodeMetadata | undefined {
    const index = this.loadIndex();
    const node = index.nodes.find(n => n.name === nodeName);
    
    if (!node) return undefined;
    
    return {
      name: node.name,
      displayName: node.displayName,
      description: node._description,
      file: `${node.name}.d.ts`,
      size: 0,
      keywords: this.extractKeywords(node),
      resources: node._metadata.resources || [],
      operations: node._metadata.operations || {},
      version: node._metadata.version || 1,
      inputs: node._metadata.inputs,
      outputs: node._metadata.outputs,
      group: node._metadata.group
    };
  }

  private extractKeywords(node: any): string[] {
    const keywords: string[] = [node.name];
    
    // Add display name words
    if (node.displayName) {
      keywords.push(...node.displayName.toLowerCase().split(/\s+/));
    }
    
    // Add resources
    if (node._metadata.resources) {
      keywords.push(...node._metadata.resources);
    }
    
    return [...new Set(keywords)]; // Remove duplicates
  }

  /**
   * Search nodes by query
   */
  searchNodes(query: string): NodeMetadata[] {
    const matchingNodeNames = this.compiler.searchNodes(query);
    const allNodes = this.getAllNodes();
    
    // Convert node names to NodeMetadata
    return matchingNodeNames
      .map(name => allNodes.find(node => node.name === name))
      .filter((node): node is NodeMetadata => node !== undefined);
  }

  /**
   * Get combined type definitions for specified patterns
   * Now supports granular patterns like "slack.message.send"
   */
  getCombinedTypes(patterns: string[]): string {
    return this.compiler.compile(patterns);
  }

  /**
   * Check if type store exists and is valid
   */
  isValid(): boolean {
    try {
      const indexPath = path.join(this.storeDir, 'index.json');
      return fs.existsSync(indexPath);
    } catch {
      return false;
    }
  }

  /**
   * Get type definition for a single node (backward compatibility)
   */
  getNodeTypes(nodeName: string): string {
    return this.compiler.compile([nodeName]);
  }

  /**
   * Get types for specific patterns
   * Examples:
   * - ["slack"] -> entire slack node
   * - ["slack.message"] -> just message namespace
   * - ["slack.message.send"] -> just send function
   * - ["slack.message.*"] -> all functions in message namespace
   */
  getTypesForPatterns(patterns: string[]): string {
    return this.compiler.compile(patterns);
  }

  /**
   * Calculate size of selected nodes (approximate)
   * Since we don't track individual sizes in tree structure,
   * this returns an estimate based on pattern count
   */
  calculateSize(patterns: string[]): number {
    // Rough estimate: 2KB per pattern
    return patterns.length * 2048;
  }

  /**
   * Clear any cached data
   */
  clearCache(): void {
    // Reset the index cache
    this.index = undefined;
  }
}