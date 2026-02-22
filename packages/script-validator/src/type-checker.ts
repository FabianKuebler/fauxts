/**
 * TypeScript type checking for workflow scripts
 */

import { Project, SourceFile, ts } from 'ts-morph';
import type { ValidationError, ValidationOptions } from './types.js';
import { DEFAULT_BASE_TYPES } from './types.js';

/**
 * Creates a ts-morph Project with in-memory file system for validation
 */
export function createValidationProject(): Project {
  return new Project({
    useInMemoryFileSystem: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2023,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      strict: true,
      noEmit: true,
      skipLibCheck: true,
    },
  });
}

/**
 * Loads type definitions into the project as virtual files
 */
export function loadTypeDefinitions(
  project: Project,
  options: ValidationOptions
): void {
  // Load base types (NodeOutput, Expression, etc.)
  const baseTypes = options.baseTypes ?? DEFAULT_BASE_TYPES;
  project.createSourceFile('base-types.d.ts', baseTypes);

  // Load the combined node type definitions
  project.createSourceFile('nodes.d.ts', options.typeDefinitions);
}

/**
 * Adds the script to validate and returns the source file
 */
export function addScriptToProject(project: Project, script: string): SourceFile {
  // Wrap script with imports to ensure types are available
  const wrappedScript = `
import { NodeOutput, Expression, Tool } from './base-types';
import { n8n } from './nodes';

${script}
`;
  return project.createSourceFile('script.ts', wrappedScript);
}

/**
 * Extracts type errors from TypeScript diagnostics
 */
export function extractTypeErrors(project: Project): ValidationError[] {
  const errors: ValidationError[] = [];
  const diagnostics = project.getPreEmitDiagnostics();

  for (const diagnostic of diagnostics) {
    const messageText = diagnostic.getMessageText();
    const message = typeof messageText === 'string'
      ? messageText
      : messageText.getMessageText();

    let line: number | undefined;
    let column: number | undefined;

    // Get line number from the diagnostic
    const lineNumber = diagnostic.getLineNumber();
    if (lineNumber !== undefined) {
      // Adjust line number to account for the wrapper imports (4 lines)
      line = Math.max(1, lineNumber - 4);
    }

    // Try to get column from start position
    const start = diagnostic.getStart();
    if (start !== undefined) {
      // Rough column estimate - ts-morph doesn't expose easy column access
      column = 0;
    }

    errors.push({
      type: 'type-error',
      message,
      line,
      column,
    });
  }

  return errors;
}
