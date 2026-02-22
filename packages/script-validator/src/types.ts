/**
 * Types for script validation
 */

export type ValidationErrorType =
  | 'type-error'
  | 'control-structure'
  | 'syntax-error';

export interface ValidationError {
  type: ValidationErrorType;
  message: string;
  line?: number;
  column?: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export interface ValidationOptions {
  /**
   * Combined TypeScript type definitions for the selected nodes.
   * This is the output from NodeRegistry.getCombinedTypes(selectedNodes).
   */
  typeDefinitions: string;

  /**
   * Base type definitions (NodeOutput, Expression, Tool, etc.).
   * If not provided, will use a minimal default.
   */
  baseTypes?: string;
}

/**
 * Default base types if none provided
 */
export const DEFAULT_BASE_TYPES = `
export interface NodeOutput { }
export interface Expression { }
export interface Tool {
  readonly input: NodeOutput;
}
export declare namespace n8n {
  function Expression(expr: string): Expression;
  function newTool(params?: { name?: string; description?: string; }): Tool;
  function agent(input: NodeOutput, params: { tools: Tool[]; prompt?: string; }): NodeOutput;
  function chatAgent(params: { tools: Tool[]; }): NodeOutput;
}
`;
