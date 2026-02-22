import { 
  RawNodeDefinition, 
  PropertyDefinition, 
  OptionDefinition,
  DisplayOptions
} from '../types/index.js';

interface VersionCondition {
  _cnd?: {
    gte?: number;
    gt?: number;
    lte?: number;
    lt?: number;
    eq?: number;
    ne?: number;
  };
}

export interface TreeNode {
  _type: 'namespace' | 'function';
  _description?: string;
  _content?: string;
  _children?: Record<string, TreeNode>;
}

export interface NodeTree {
  name: string;
  displayName: string;
  _description: string;
  _type: 'namespace' | 'function';
  _content?: string;
  _children?: Record<string, TreeNode>;
  // Metadata for runtime queries
  _metadata: {
    group?: string[];
    version?: number;
    inputs: {
      type: 'none' | 'single' | 'fixed' | 'dynamic';
      count?: number;
    };
    outputs: {
      type: 'single' | 'fixed' | 'dynamic';
      count?: number;
    };
    resources?: string[];
    operations?: Record<string, string[]>;
  };
}

/**
 * Converts n8n node definitions into a tree structure
 */
export class TreeBuilder {
  private node: RawNodeDefinition;
  private baseName: string;

  constructor(node: RawNodeDefinition, baseName: string) {
    this.node = node;
    this.baseName = baseName;
  }

  /**
   * Build the tree structure for this node
   */
  build(): NodeTree {
    // Extract metadata
    const metadata = {
      group: this.node.group,
      version: this.node.defaultVersion || this.getMaxVersion(this.node.version),
      inputs: this.getInputMetadata(),
      outputs: this.getOutputMetadata(),
      resources: this.extractResources(),
      operations: this.extractOperations()
    };

    const tree: NodeTree = {
      name: this.baseName,
      displayName: this.node.displayName || this.baseName,
      _description: this.node.description || `${this.node.displayName || this.baseName} operations`,
      _type: 'namespace', // Will be overridden for simple nodes
      _metadata: metadata
    };

    // Check if it's a simple function node (no resources/operations)
    const resourceProp = this.node.properties?.find(p => p.name === 'resource');
    const operationProp = this.node.properties?.find(p => p.name === 'operation');
    
    if (!resourceProp && !operationProp) {
      // Simple function node (like if, webhook, merge)
      tree._type = 'function';
      tree._content = this.generateFunctionWithInterfaces(
        this.baseName,
        undefined,
        undefined,
        this.node.displayName || this.baseName,
        this.node.description,
        true // isNodeLevel
      );
    } else {
      // Complex node with namespaces
      tree._children = this.buildChildren();
    }

    return tree;
  }

  private buildChildren(): Record<string, TreeNode> {
    const children: Record<string, TreeNode> = {};
    const resourceProp = this.node.properties?.find(p => p.name === 'resource');
    const operationProp = this.node.properties?.find(p => p.name === 'operation');

    if (resourceProp && resourceProp.options) {
      // Node has resources
      for (const resource of resourceProp.options) {
        const resourceNode: TreeNode = {
          _type: 'namespace',
          _description: resource.description || `${resource.name} operations`,
          _children: {}
        };

        // Find operations for this resource
        const operations = this.getOperationsForResource(resource.value);
        
        for (const operation of operations) {
          const functionNode: TreeNode = {
            _type: 'function',
            _description: operation.description || operation.name,
            _content: this.generateFunctionWithInterfaces(
              operation.value,
              resource.value,
              operation.value,
              operation.name,
              operation.description
            )
          };
          resourceNode._children![operation.value] = functionNode;
        }

        children[resource.value] = resourceNode;
      }
    } else if (operationProp && operationProp.options) {
      // Node has operations but no resources
      for (const operation of operationProp.options) {
        const functionNode: TreeNode = {
          _type: 'function',
          _description: operation.description || operation.name,
          _content: this.generateFunctionWithInterfaces(
            operation.value,
            undefined,
            operation.value,
            operation.name,
            operation.description
          )
        };
        children[operation.value] = functionNode;
      }
    }

    return children;
  }

  private getOperationsForResource(resourceValue: string): OptionDefinition[] {
    const operationProps = this.node.properties?.filter(p => 
      p.name === 'operation' && 
      p.displayOptions?.show?.resource?.includes(resourceValue)
    ) || [];
    
    const operations: OptionDefinition[] = [];
    for (const prop of operationProps) {
      if (prop.options) {
        operations.push(...prop.options);
      }
    }
    
    return operations;
  }

  private generateFunctionWithInterfaces(
    functionName: string,
    resource?: string,
    operation?: string,
    displayName?: string,
    description?: string,
    isNodeLevel: boolean = false
  ): string {
    const { inputParams, outputType } = this.getInputOutputSignature();
    const parameters = this.getFilteredParameters(resource, operation);
    
    let content = '';

    // Generate parameter interface if needed
    if (parameters.length > 0) {
      const interfaceName = `${this.capitalize(functionName)}Params`;
      content += this.generateInterface(interfaceName, parameters);
      content += '\n\n';
    }

    // Generate JSDoc
    if (displayName || description) {
      content += '/**\n';
      if (displayName) {
        content += ` * ${displayName}\n`;
      }
      if (description) {
        content += ` * ${description}\n`;
      }
      content += ' */\n';
    }

    // Generate function signature
    content += `export function ${functionName}(`;
    
    const allParams = [...inputParams];
    if (parameters.length > 0) {
      const interfaceName = `${this.capitalize(functionName)}Params`;
      allParams.push({ name: 'params', type: interfaceName });
    }
    
    content += allParams.map(p => `${p.name}: ${p.type}`).join(', ');
    content += `): ${outputType};`;

    return content;
  }

  private generateInterface(name: string, parameters: PropertyDefinition[]): string {
    let content = `export interface ${name} {\n`;
    
    const addedParams = new Set<string>();
    const nodeVersion = this.node.defaultVersion || this.getMaxVersion(this.node.version);
    
    for (const param of parameters) {
      if (addedParams.has(param.name)) continue;
      addedParams.add(param.name);
      
      // Add JSDoc for parameter
      if (param.displayName || param.description) {
        content += '  /**\n';
        if (param.displayName) {
          content += `   * ${param.displayName}\n`;
        }
        if (param.description) {
          content += `   * ${param.description}\n`;
        }
        content += '   */\n';
      }
      
      const propertyType = this.getParameterType(param, nodeVersion);
      
      // Determine if parameter is truly optional
      // A parameter is optional if:
      // 1. It's not required OR
      // 2. It has conditional display options (might be hidden)
      const isConditionallyDisplayed = param.displayOptions?.show && 
        Object.keys(param.displayOptions.show).some(key => 
          key !== 'resource' && key !== 'operation'
        );
      const isOptional = !param.required || isConditionallyDisplayed;
      
      content += `  ${param.name}${isOptional ? '?' : ''}: ${propertyType};\n`;
    }
    
    content += '}';
    return content;
  }

  private getInputOutputSignature(): { inputParams: any[], outputType: string } {
    const isTrigger = this.node.group?.includes('trigger') || this.node.group?.includes('schedule');
    let inputParams: any[] = [];
    let outputType = 'NodeOutput';

    // Handle inputs
    if (!isTrigger) {
      if (typeof this.node.inputs === 'string') {
        // Dynamic inputs
        inputParams = [{ name: 'inputs', type: 'NodeOutput[]' }];
      } else if (Array.isArray(this.node.inputs)) {
        if (this.node.inputs.length === 0) {
          inputParams = [];
        } else if (this.node.inputs.length === 1) {
          inputParams = [{ name: 'input', type: 'NodeOutput' }];
        } else {
          // Fixed multiple inputs - tuple
          const tupleType = `[${this.node.inputs.map(() => 'NodeOutput').join(', ')}]`;
          inputParams = [{ name: 'inputs', type: tupleType }];
        }
      } else {
        inputParams = [{ name: 'input', type: 'NodeOutput' }];
      }
    }

    // Handle outputs
    if (typeof this.node.outputs === 'string') {
      outputType = 'NodeOutput[]';
    } else if (Array.isArray(this.node.outputs)) {
      if (this.node.outputs.length === 1) {
        outputType = 'NodeOutput';
      } else {
        // Fixed multiple outputs - tuple
        outputType = `[${this.node.outputs.map(() => 'NodeOutput').join(', ')}]`;
      }
    }

    return { inputParams, outputType };
  }

  private getFilteredParameters(resource?: string, operation?: string): PropertyDefinition[] {
    if (!this.node.properties) return [];
    
    const nodeVersion = this.node.defaultVersion || this.getMaxVersion(this.node.version);
    
    return this.node.properties.filter(prop => {
      // Skip resource and operation properties
      if (prop.name === 'resource' || prop.name === 'operation') {
        return false;
      }

      // Check hide conditions first
      if (prop.displayOptions?.hide) {
        const hide = prop.displayOptions.hide;
        
        // Check @version in hide conditions
        if (hide['@version'] && this.matchesVersionCondition(nodeVersion, hide['@version'])) {
          return false; // Hide this property
        }
        
        // Check other hide conditions
        if (resource && hide.resource && hide.resource.includes(resource)) {
          return false;
        }
        
        if (operation && hide.operation && hide.operation.includes(operation)) {
          return false;
        }
      }

      // Check show conditions
      if (prop.displayOptions?.show) {
        const show = prop.displayOptions.show;
        
        // Check @version in show conditions
        if (show['@version'] && !this.matchesVersionCondition(nodeVersion, show['@version'])) {
          return false; // Don't show this property
        }
        
        // Check resource match
        if (resource && show.resource) {
          if (!show.resource.includes(resource)) {
            return false;
          }
        }
        
        // Check operation match
        if (operation && show.operation) {
          if (!show.operation.includes(operation)) {
            return false;
          }
        }
      }
      
      return true;
    });
  }

  private getParameterType(param: PropertyDefinition, nodeVersion?: number): string {
    switch (param.type) {
      case 'string':
        if (param.options && param.options.length > 0) {
          return param.options.map(opt => `'${opt.value}'`).join(' | ');
        }
        return 'string | Expression';

      case 'json':
        return 'string | Expression';
      
      case 'number':
        return 'number | Expression';
      
      case 'boolean':
        return 'boolean | Expression';
      
      case 'options':
        if (param.options && param.options.length > 0) {
          return param.options.map(opt => `'${opt.value}'`).join(' | ');
        }
        return 'string';
      
      case 'multiOptions':
        if (param.options && param.options.length > 0) {
          const unionType = param.options.map(opt => `'${opt.value}'`).join(' | ');
          return `(${unionType})[]`;
        }
        return 'string[]';
      
      case 'collection':
        return this.generateCollectionType(param, nodeVersion);
      
      case 'fixedCollection':
        return this.generateFixedCollectionType(param, nodeVersion);
      
      case 'assignmentCollection':
        return this.generateAssignmentCollectionType();
      
      case 'dateTime':
        return 'string | Expression';
      
      case 'filter':
        return this.generateFilterType();
      
      default:
        return 'any';
    }
  }

  private generateCollectionType(param: PropertyDefinition, nodeVersion?: number): string {
    if (!param.options || param.options.length === 0) {
      return 'Record<string, any>';
    }

    const properties = param.options
      .filter((option: any) => {
        // Check version conditions for nested options
        if (!nodeVersion) return true;
        
        // Check hide conditions
        if (option.displayOptions?.hide?.['@version']) {
          if (this.matchesVersionCondition(nodeVersion, option.displayOptions.hide['@version'])) {
            return false;
          }
        }
        
        // Check show conditions
        if (option.displayOptions?.show?.['@version']) {
          if (!this.matchesVersionCondition(nodeVersion, option.displayOptions.show['@version'])) {
            return false;
          }
        }
        
        return true;
      })
      .map((option: any) => {
        const optionParam: PropertyDefinition = {
          name: option.name || option.value,
          displayName: option.displayName || option.name || option.value,
          type: option.type || 'string',
          required: option.required || false,
          options: option.options,
          displayOptions: option.displayOptions,
          typeOptions: option.typeOptions,
          default: option.default,
          placeholder: option.placeholder,
          description: option.description,
          noDataExpression: option.noDataExpression
        };
        
        const optionType = this.getParameterType(optionParam, nodeVersion);
        return `${option.name || option.value}?: ${optionType}`;
      }).join('; ');

    return `{ ${properties} }`;
  }

  private generateFixedCollectionType(param: PropertyDefinition, nodeVersion?: number): string {
    if (!param.options || param.options.length === 0) {
      return 'Record<string, any>';
    }

    const isMultipleValues = param.typeOptions?.multipleValues === true;
    const collectionProperties: string[] = [];

    for (const option of param.options as any[]) {
      if (!option.values || option.values.length === 0) {
        continue;
      }

      const valueProperties = option.values
        .filter((value: any) => {
          if (!nodeVersion) return true;
          
          // Check hide conditions
          if (value.displayOptions?.hide?.['@version']) {
            if (this.matchesVersionCondition(nodeVersion, value.displayOptions.hide['@version'])) {
              return false;
            }
          }
          
          // Check show conditions
          if (value.displayOptions?.show?.['@version']) {
            if (!this.matchesVersionCondition(nodeVersion, value.displayOptions.show['@version'])) {
              return false;
            }
          }
          
          return true;
        })
        .map((value: any) => {
          const valueParam: PropertyDefinition = {
            name: value.name,
            displayName: value.displayName || value.name,
            type: value.type || 'string',
            required: value.required || false,
            options: value.options,
            displayOptions: value.displayOptions,
            typeOptions: value.typeOptions,
            default: value.default,
            placeholder: value.placeholder,
            description: value.description,
            noDataExpression: value.noDataExpression
          };
          
          const valueType = this.getParameterType(valueParam, nodeVersion);
          const isOptional = !value.required;
          return `${value.name}${isOptional ? '?' : ''}: ${valueType}`;
        }).join('; ');

      const objectType = `{ ${valueProperties} }`;
      const propertyType = isMultipleValues ? `Array<${objectType}>` : objectType;
      collectionProperties.push(`${option.name}?: ${propertyType}`);
    }

    return `{ ${collectionProperties.join('; ')} }`;
  }

  private generateAssignmentCollectionType(): string {
    return `{
      assignments: Array<{
        name: string;
        value: string | boolean | number | 'array' | 'object' | Expression;
        type: 'string' | 'boolean' | 'number' | 'array' | 'object';
      }>
    }`;
  }

  private generateFilterType(): string {
    return `{
      conditions: Array<{
        options?: {
          caseSensitive?: boolean;
          leftValue?: string;
          typeValidation?: 'strict' | 'loose';
          version?: number;
        };
        leftValue: string | Expression;
        rightValue: string | Expression;
        operator: {
          type: 'string' | 'number' | 'boolean' | 'array' | 'object' | 'dateTime' | 'any';
          operation: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'startsWith' | 'endsWith' | 'regex' | 'notRegex' | 'gt' | 'gte' | 'lt' | 'lte' | 'isEmpty' | 'isNotEmpty' | 'true' | 'false' | 'lengthEquals' | 'lengthNotEquals' | 'lengthGt' | 'lengthGte' | 'lengthLt' | 'lengthLte' | 'after' | 'before' | 'onOrAfter' | 'onOrBefore';
        };
      }>;
      combinator: 'and' | 'or';
    }`;
  }

  private generateNodeJSDoc(displayName?: string, description?: string): string {
    if (!displayName && !description) return '';
    
    let content = '/**\n';
    if (displayName) {
      content += ` * ${displayName}\n`;
    }
    if (description) {
      content += ` * ${description}\n`;
    }
    content += ' */';
    return content;
  }

  private capitalize(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  private getInputMetadata(): { type: 'none' | 'single' | 'fixed' | 'dynamic'; count?: number } {
    const isTrigger = this.node.group?.includes('trigger') || this.node.group?.includes('schedule');
    
    if (isTrigger || !this.node.inputs || (Array.isArray(this.node.inputs) && this.node.inputs.length === 0)) {
      return { type: 'none' };
    }
    
    if (typeof this.node.inputs === 'string') {
      return { type: 'dynamic' };
    }
    
    if (Array.isArray(this.node.inputs)) {
      if (this.node.inputs.length === 1) {
        return { type: 'single' };
      } else {
        return { type: 'fixed', count: this.node.inputs.length };
      }
    }
    
    return { type: 'single' };
  }

  private getOutputMetadata(): { type: 'single' | 'fixed' | 'dynamic'; count?: number } {
    if (typeof this.node.outputs === 'string') {
      return { type: 'dynamic' };
    }
    
    if (Array.isArray(this.node.outputs)) {
      if (this.node.outputs.length === 1) {
        return { type: 'single' };
      } else {
        return { type: 'fixed', count: this.node.outputs.length };
      }
    }
    
    return { type: 'single' };
  }

  private extractResources(): string[] | undefined {
    const resourceProp = this.node.properties?.find(p => p.name === 'resource');
    if (resourceProp?.options) {
      return resourceProp.options.map(opt => opt.value);
    }
    return undefined;
  }

  private extractOperations(): Record<string, string[]> | undefined {
    const resources = this.extractResources();
    if (!resources || resources.length === 0) {
      // Check for operations without resources
      const operationProp = this.node.properties?.find(p => p.name === 'operation');
      if (operationProp?.options) {
        return { '_default': operationProp.options.map(opt => opt.value) };
      }
      return undefined;
    }
    
    const operations: Record<string, string[]> = {};
    for (const resource of resources) {
      const ops = this.getOperationsForResource(resource);
      if (ops.length > 0) {
        operations[resource] = ops.map(op => op.value);
      }
    }
    
    return Object.keys(operations).length > 0 ? operations : undefined;
  }

  private matchesVersionCondition(nodeVersion: number, versionConditions: any[]): boolean {
    if (!versionConditions || versionConditions.length === 0) return true;
    
    for (const condition of versionConditions) {
      // Simple version number
      if (typeof condition === 'number') {
        if (condition === nodeVersion) return true;
      }
      // Condition object
      else if (typeof condition === 'object' && condition._cnd) {
        if (this.checkVersionCondition(nodeVersion, condition)) return true;
      }
    }
    
    return false;
  }

  private checkVersionCondition(version: number, condition: VersionCondition): boolean {
    if (!condition._cnd) return false;
    
    const cnd = condition._cnd;
    if (cnd.gte !== undefined && version < cnd.gte) return false;
    if (cnd.gt !== undefined && version <= cnd.gt) return false;
    if (cnd.lte !== undefined && version > cnd.lte) return false;
    if (cnd.lt !== undefined && version >= cnd.lt) return false;
    if (cnd.eq !== undefined && version !== cnd.eq) return false;
    if (cnd.ne !== undefined && version === cnd.ne) return false;
    
    return true;
  }

  private getMaxVersion(version: number | number[] | undefined): number {
    if (!version) return 1;
    if (Array.isArray(version)) {
      return Math.max(...version);
    }
    return version;
  }
}