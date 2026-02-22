import * as fs from 'fs';
import * as path from 'path';
import { Project } from 'ts-morph';
import { TreeStoreIndex } from './TypeStoreGenerator.js';
import { NodeTree, TreeNode } from './TreeBuilder.js';

interface SelectedContent {
  path: string[];
  content: string;
  description?: string;
  isNamespace?: boolean;
}

/**
 * Compiles TypeScript definitions from tree structure based on patterns
 */
export class TreeCompiler {
  private index!: TreeStoreIndex;
  private indexPath: string;

  constructor(storeDir: string = './type-store') {
    this.indexPath = path.join(storeDir, 'index.json');
    this.loadIndex();
  }

  /**
   * Compile TypeScript definitions for given patterns
   * @param patterns Array of patterns like ["slack.message.send", "if", "spotify.*"]
   */
  public compile(patterns: string[]): string {
    const selectedContents: SelectedContent[] = [];
    
    // Process each pattern
    for (const pattern of patterns) {
      const parts = pattern.split('.');
      
      // Find matching node
      const nodeName = parts[0];
      const node = this.index.nodes.find(n => n.name === nodeName);
      
      if (!node) {
        console.warn(`Warning: Node "${nodeName}" not found`);
        continue;
      }
      
      // Extract content based on pattern
      if (parts.length === 1) {
        // Full node selection (e.g., "slack" or "if")
        this.extractFullNode(node, selectedContents);
      } else {
        // Partial selection (e.g., "slack.message" or "slack.message.send")
        this.extractPartialNode(node, parts.slice(1), selectedContents);
      }
    }
    
    // Generate TypeScript from selected contents
    return this.generateTypeScript(selectedContents);
  }

  /**
   * Search nodes by query and return matching node names
   */
  public searchNodes(query: string): string[] {
    const queryLower = query.toLowerCase();
    const matchingNodes: string[] = [];
    
    for (const node of this.index.nodes) {
      // Check node name
      if (node.name.toLowerCase().includes(queryLower)) {
        matchingNodes.push(node.name);
        continue;
      }
      
      // Check display name
      if (node.displayName.toLowerCase().includes(queryLower)) {
        matchingNodes.push(node.name);
        continue;
      }
      
      // Check description
      if (node._description.toLowerCase().includes(queryLower)) {
        matchingNodes.push(node.name);
        continue;
      }
    }
    
    return [...new Set(matchingNodes)]; // Remove duplicates
  }

  /**
   * Get all available nodes
   */
  public getAllNodes(): Array<{ name: string; displayName: string; description: string }> {
    return this.index.nodes.map(node => ({
      name: node.name,
      displayName: node.displayName,
      description: node._description
    }));
  }

  private loadIndex(): void {
    if (!fs.existsSync(this.indexPath)) {
      throw new Error(`Type store index not found at ${this.indexPath}. Run type generation first.`);
    }
    this.index = JSON.parse(fs.readFileSync(this.indexPath, 'utf-8'));
  }

  private extractFullNode(node: NodeTree, selectedContents: SelectedContent[]): void {
    if (node._type === 'function') {
      // Simple function node (e.g., "if")
      if (node._content) {
        selectedContents.push({
          path: [node.name],
          content: node._content,
          description: node._description
        });
      } else {
        console.warn(`Warning: Function node "${node.name}" has no content`);
      }
    } else {
      // Namespace node - add namespace metadata
      selectedContents.push({
        path: [node.name],
        content: '',
        description: node._description || node.displayName,
        isNamespace: true
      });
      // Extract all children
      this.extractNamespaceContents(node, [node.name], selectedContents);
    }
  }

  private extractPartialNode(node: NodeTree, pathParts: string[], selectedContents: SelectedContent[]): void {
    // Start with the node itself as the current context
    let current: TreeNode = node;
    const fullPath = [node.name];
    
    // Navigate through the path
    for (let i = 0; i < pathParts.length; i++) {
      const part = pathParts[i];
      
      if (part === '*') {
        // Wildcard - extract everything at this level
        if (current._children) {
          for (const [childName, child] of Object.entries(current._children)) {
            this.extractNodeContents(child, [...fullPath, childName], selectedContents);
          }
        }
        return;
      }
      
      // Navigate to child
      if (!current._children || !current._children[part]) {
        console.warn(`Warning: Path "${fullPath.join('.')}.${part}" not found`);
        return;
      }
      
      current = current._children[part];
      fullPath.push(part);
    }
    
    // Extract content from the final node
    this.extractNodeContents(current, fullPath, selectedContents);
  }

  private extractNodeContents(node: TreeNode, path: string[], selectedContents: SelectedContent[]): void {
    if (node._type === 'function') {
      if (node._content) {
        selectedContents.push({
          path: path,
          content: node._content,
          description: node._description
        });
      } else {
        console.warn(`Warning: Function node at path "${path.join('.')}" has no content`);
      }
    } else {
      // Namespace - add namespace metadata if not root level
      if (path.length > 1) {
        selectedContents.push({
          path: path,
          content: '',
          description: node._description,
          isNamespace: true
        });
      }
      // Extract all children
      this.extractNamespaceContents(node, path, selectedContents);
    }
  }

  private extractNamespaceContents(node: TreeNode, path: string[], selectedContents: SelectedContent[]): void {
    if (!node._children) return;
    
    for (const [childName, child] of Object.entries(node._children)) {
      this.extractNodeContents(child, [...path, childName], selectedContents);
    }
  }

  private generateTypeScript(selectedContents: SelectedContent[]): string {
    if (selectedContents.length === 0) {
      return this.index.baseTypesContent;
    }
    
    // Start with base types content (includes n8n namespace with Expression, newTool, agent, etc.)
    let output = '';
    
    // Extract everything before the closing brace of the n8n namespace from base types
    const baseTypesContent = this.index.baseTypesContent;
    const namespaceEndIndex = baseTypesContent.lastIndexOf('}');
    
    if (namespaceEndIndex === -1) {
      throw new Error('Invalid base types format: missing closing brace for n8n namespace');
    }
    
    // Include base types up to (but not including) the final closing brace
    output += baseTypesContent.substring(0, namespaceEndIndex);
    
    // Group contents by namespace hierarchy
    const namespaceTree = this.buildNamespaceTree(selectedContents);
    
    // Add selected node types inside the existing n8n namespace
    if (namespaceTree.size > 0) {
      output += this.generateNamespaceContent(namespaceTree, 1);
    }
    
    // Close the n8n namespace
    output += '}';
    
    // Format the output using ts-morph
    return this.formatTypeScript(output);
  }
  
  /**
   * Format TypeScript code using ts-morph for consistent output
   */
  private formatTypeScript(code: string): string {
    try {
      // Create a temporary project for formatting
      const project = new Project({
        useInMemoryFileSystem: true,
        compilerOptions: {
          target: 99, // ESNext
          module: 99, // ESNext
          declaration: true
        }
      });
      
      // Add the code as a source file
      const sourceFile = project.createSourceFile('temp.d.ts', code, {
        overwrite: true
      });
      
      // Format the source file
      sourceFile.formatText({
        indentSize: 2,
        indentStyle: 2, // Space
        ensureNewLineAtEndOfFile: true,
        insertSpaceAfterCommaDelimiter: true,
        insertSpaceAfterSemicolonInForStatements: true,
        insertSpaceBeforeAndAfterBinaryOperators: true,
        insertSpaceAfterKeywordsInControlFlowStatements: true,
        insertSpaceAfterFunctionKeywordForAnonymousFunctions: false,
        insertSpaceAfterOpeningAndBeforeClosingNonemptyParenthesis: false,
        insertSpaceAfterOpeningAndBeforeClosingNonemptyBrackets: false,
        insertSpaceAfterOpeningAndBeforeClosingNonemptyBraces: true,
        insertSpaceAfterOpeningAndBeforeClosingTemplateStringBraces: false,
        placeOpenBraceOnNewLineForFunctions: false,
        placeOpenBraceOnNewLineForControlBlocks: false
      });
      
      // Return the formatted text
      return sourceFile.getFullText();
    } catch (error) {
      console.warn('Warning: Failed to format TypeScript output, returning unformatted code', error);
      return code;
    }
  }

  private buildNamespaceTree(contents: SelectedContent[]): Map<string, any> {
    const tree = new Map<string, any>();
    
    // Sort contents by path to ensure consistent ordering
    const sortedContents = [...contents].sort((a, b) => {
      // Sort by path depth first, then alphabetically
      if (a.path.length !== b.path.length) {
        return a.path.length - b.path.length;
      }
      return a.path.join('.').localeCompare(b.path.join('.'));
    });
    
    for (const item of sortedContents) {
      let current = tree;
      
      // Navigate/create namespace path (skip first element which is node name)
      for (let i = 0; i < item.path.length - 1; i++) {
        const part = item.path[i];
        
        if (!current.has(part)) {
          current.set(part, new Map<string, any>());
        }
        current = current.get(part);
      }
      
      // Add content at the final level
      const lastPart = item.path[item.path.length - 1];
      if (!current.has(lastPart)) {
        current.set(lastPart, new Map<string, any>());
      }
      
      // Store content with special keys
      const targetMap = current.get(lastPart);
      if (item.isNamespace) {
        targetMap.set('__description__', item.description);
        targetMap.set('__isNamespace__', true);
      } else if (item.content) {
        targetMap.set('__content__', item.content);
      }
    }
    
    return tree;
  }

  private generateNamespaceContent(tree: Map<string, any>, depth: number): string {
    let output = '';
    const indent = '  '.repeat(depth);
    
    // Sort entries for consistent output
    const entries = Array.from(tree.entries()).sort(([a], [b]) => a.localeCompare(b));
    
    for (const [name, value] of entries) {
      // Skip special metadata keys
      if (name.startsWith('__')) {
        continue;
      }
      
      // value should be a Map for child nodes
      if (!(value instanceof Map)) {
        console.warn(`Warning: Expected Map for ${name}, got ${typeof value}`);
        continue;
      }
      
      // Check if this is a namespace or a function
      const hasContent = value.has('__content__');
      const hasChildren = Array.from(value.keys()).some(k => 
        !k.startsWith('__') // Exclude special keys
      );
      
      if (hasChildren) {
        // It's a namespace - check for description
        const description = value.get('__description__');
        if (description) {
          output += `${indent}/**\n`;
          output += `${indent} * ${description}\n`;
          output += `${indent} */\n`;
        }
        output += `${indent}export namespace ${name} {\n`;
        output += this.generateNamespaceContent(value, depth + 1);
        output += `${indent}}\n\n`;
      } else if (hasContent) {
        // It's just content (function)
        const content = value.get('__content__');
        const lines = content.split('\n');
        for (const line of lines) {
          if (line.trim()) {
            output += indent + line + '\n';
          }
        }
        output += '\n';
      }
    }
    
    return output;
  }
}