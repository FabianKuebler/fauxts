/**
 * Consolidated type definitions for n8n node type system
 */

// Raw node definition from nodes.json
export interface RawNodeDefinition {
  name: string;
  displayName: string;
  group?: string[];
  inputs?: string | string[];
  outputs?: string | string[];
  outputNames?: string[];
  properties?: PropertyDefinition[];
  icon?: string;
  iconColor?: string;
  iconUrl?: string;
  description?: string;
  defaults?: any;
  version?: number | number[];
  defaultVersion?: number;
  subtitle?: string;
  parameterPane?: string;
  requiredInputs?: string;
  inputNames?: string[];
  codex?: any;
}

export interface PropertyDefinition {
  name: string;
  displayName: string;
  type: string;
  required?: boolean;
  default?: any;
  options?: OptionDefinition[];
  displayOptions?: DisplayOptions;
  placeholder?: string;
  description?: string;
  typeOptions?: any;
  noDataExpression?: boolean;
}

export interface OptionDefinition {
  name: string;
  value: string;
  description?: string;
  action?: string;
}

export interface DisplayOptions {
  show?: Record<string, any[]>;
  hide?: Record<string, any[]>;
}

// Input/Output metadata types
export interface NodeOutputMetadata {
  type: 'single' | 'fixed' | 'dynamic';
  count?: number; // only present for 'fixed' type
}

export interface NodeInputMetadata {
  type: 'none' | 'single' | 'fixed' | 'dynamic';
  count?: number; // only present for 'fixed' type
}

// Full node metadata interface
export interface NodeMetadata {
  name: string;
  displayName: string;
  description: string;
  file: string;
  group?: string[];
  resources?: string[];
  operations?: Record<string, string[]>;
  keywords?: string[];
  size: number;
  version?: number;
  outputs: NodeOutputMetadata;
  inputs: NodeInputMetadata;
}

// Type store index structure
export interface TypeStoreIndex {
  nodes: NodeMetadata[];
}

// Node definition from script-mapper (for runtime use)
export interface NodeDefinition {
  name: string;
  displayName: string;
  description?: string;
  group?: string[];
  version?: number;
  inputs?: {
    type: 'none' | 'single' | 'fixed' | 'dynamic';
    count?: number;
  };
  outputs?: {
    type: 'single' | 'fixed' | 'dynamic';
    count?: number;
  };
  resources?: string[];
  operations?: Record<string, string[]>;
}

// Subset type for backward compatibility with ai-prompt-engine
export type TypeStoreNode = Pick<NodeMetadata, 
  'name' | 'displayName' | 'description' | 'file' | 'resources' | 'operations'
>;

// Node classification info (used by ai-prompt-engine)
export interface NodeInfo {
  name: string;
  displayName: string;
  description: string;
}