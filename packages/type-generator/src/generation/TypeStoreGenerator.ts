import * as fs from 'fs';
import * as path from 'path';
import { RawNodeDefinition } from '../types/index.js';
import { TreeBuilder, NodeTree } from './TreeBuilder.js';

export interface TreeStoreIndex {
  generated: string;
  totalNodes: number;
  baseTypesContent: string;
  nodes: NodeTree[];
}

/**
 * Generates and stores type definitions in a tree structure
 */
export class TypeStoreGenerator {
  private nodeDefinitions: RawNodeDefinition[];
  private storeDir: string;

  constructor(nodesJsonPath: string | RawNodeDefinition[], storeDir: string = './type-store') {
    this.storeDir = storeDir;
    
    if (typeof nodesJsonPath === 'string') {
      this.nodeDefinitions = JSON.parse(fs.readFileSync(nodesJsonPath, 'utf-8'));
    } else {
      this.nodeDefinitions = nodesJsonPath;
    }
  }

  /**
   * Generate tree structure for all nodes and store in index.json
   */
  public generateAndStoreAllTypes(): void {
    console.log(`Generating type trees for ${this.nodeDefinitions.length} node definitions...`);
    
    // Ensure store directory exists
    this.ensureStoreDirectory();
    
    // Group nodes by base name
    const nodeGroups = this.groupNodesByBaseName();
    
    // Generate tree for each node
    const nodeTrees: NodeTree[] = [];
    
    for (const [baseName, nodes] of Object.entries(nodeGroups)) {
      console.log(`Processing ${baseName}...`);
      
      // Get latest version of node
      const latestNode = this.getLatestVersionNode(nodes);
      
      // Build tree structure
      const treeBuilder = new TreeBuilder(latestNode, baseName);
      const tree = treeBuilder.build();
      
      nodeTrees.push(tree);
    }
    
    // Read base types from the existing file
    const baseTypesContent = this.readBaseTypes();
    
    // Create the complete index
    const index: TreeStoreIndex = {
      generated: new Date().toISOString(),
      totalNodes: nodeTrees.length,
      baseTypesContent: baseTypesContent,
      nodes: nodeTrees
    };
    
    // Write index.json
    const indexPath = path.join(this.storeDir, 'index.json');
    fs.writeFileSync(indexPath, JSON.stringify(index, null, 2));
    
    console.log(`✅ Generated type trees for ${nodeTrees.length} nodes`);
    console.log(`📁 Stored in ${indexPath}`);
  }

  /**
   * Load nodes from multiple JSON files and merge them
   */
  public static loadAndMergeNodes(jsonPaths: string[]): RawNodeDefinition[] {
    const allNodes: RawNodeDefinition[] = [];
    
    for (const jsonPath of jsonPaths) {
      console.log(`Loading nodes from ${jsonPath}...`);
      const nodes = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
      
      if (Array.isArray(nodes)) {
        allNodes.push(...nodes);
      } else {
        console.warn(`Warning: ${jsonPath} does not contain an array of nodes`);
      }
    }
    
    console.log(`Loaded ${allNodes.length} total nodes from ${jsonPaths.length} files`);
    return allNodes;
  }

  private ensureStoreDirectory(): void {
    if (!fs.existsSync(this.storeDir)) {
      fs.mkdirSync(this.storeDir, { recursive: true });
    }
  }

  private readBaseTypes(): string {
    const baseTypesPath = path.join(this.storeDir, 'base-types.d.ts');
    
    // Check if base-types.d.ts exists
    if (!fs.existsSync(baseTypesPath)) {
      throw new Error(`base-types.d.ts not found at ${baseTypesPath}. This file must be manually created.`);
    }
    
    return fs.readFileSync(baseTypesPath, 'utf-8');
  }

  private groupNodesByBaseName(): Record<string, RawNodeDefinition[]> {
    const groups: Record<string, RawNodeDefinition[]> = {};
    
    for (const node of this.nodeDefinitions) {
      const baseName = this.getNodeBaseName(node.name);
      if (!groups[baseName]) {
        groups[baseName] = [];
      }
      groups[baseName].push(node);
    }
    
    return groups;
  }

  private getNodeBaseName(name: string): string {
    const parts = name.split('.');
    return parts[parts.length - 1] || '';
  }

  private getLatestVersionNode(nodes: RawNodeDefinition[]): RawNodeDefinition {
    const sorted = nodes.sort((a, b) => {
      const versionA = a.version ? this.getMaxVersion(a.version) : 0;
      const versionB = b.version ? this.getMaxVersion(b.version) : 0;
      return versionB - versionA;
    });
    
    const firstNode = sorted[0];
    if (!firstNode) {
      throw new Error('No nodes found to get latest version from');
    }
    
    return firstNode;
  }

  private getMaxVersion(version: number | number[] | undefined): number {
    if (!version) return 1;
    if (Array.isArray(version)) {
      return Math.max(...version);
    }
    return version;
  }
}