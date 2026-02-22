export interface NodeOutput {
  nodeId: string;
  portIndex: number;
  context: any; // Using 'any' to avoid circular dependency, will be WorkflowContext or ToolContext
}

export interface Tool {
  input: NodeOutput;
}

export interface Expression {
  __n8nExpression: true;
  value: string;
}

export interface WorkflowNode {
  name: string;
  type: string;
  position: [number, number];
  parameters: Record<string, any>;
  typeVersion?: number;
}

export interface WorkflowConnection {
  node: string;
  type: string;
  index: number;
}

export interface WorkflowMeta {
  userQuery?: string;
}

export interface WorkflowJSON {
  nodes: WorkflowNode[];
  connections: Record<string, {
    main: WorkflowConnection[][];
  }>;
  meta?: WorkflowMeta;
}

export interface NodeInfo {
  id: string;
  type: string;
  position: [number, number];
  parameters: any;
  typeInfo: {
    node: string;
    resource?: string;
    operation?: string;
  };
}

export interface Connection {
  outputType: string;
  outputPort: number;
  targetNode: string;
  targetPort: number;
}

export interface WorkerInput {
  typescript: string;
  typesPath?: string;
  userQuery?: string;
}

export interface WorkerOutput {
  success: boolean;
  workflow?: WorkflowJSON;
  error?: {
    message: string;
    line?: number;
    column?: number;
  };
}