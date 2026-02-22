/**
 * @fauxts/script-validator
 *
 * Validates AI-generated TypeScript workflow scripts before execution.
 *
 * Two validation checks:
 * 1. TypeScript type checking - ensures only declared functions are used
 * 2. AST validation - ensures no control structures (if, for, while, etc.)
 */

export * from './types.js';

import type { ValidationResult, ValidationOptions } from './types.js';
import {
  createValidationProject,
  loadTypeDefinitions,
  addScriptToProject,
  extractTypeErrors
} from './type-checker.js';
import { validateNoControlStructures } from './ast-validator.js';

export class ScriptValidator {
  /**
   * Validates a TypeScript workflow script.
   *
   * @param script - The TypeScript DSL code to validate
   * @param options - Type definitions for validation
   * @returns Validation result with any errors found
   *
   * @example
   * ```typescript
   * const validator = new ScriptValidator();
   * const nodeTypes = nodeRegistry.getCombinedTypes(selectedNodes);
   *
   * const result = await validator.validate(script, {
   *   typeDefinitions: nodeTypes,
   * });
   *
   * if (!result.valid) {
   *   console.error('Validation errors:', result.errors);
   * }
   * ```
   */
  async validate(script: string, options: ValidationOptions): Promise<ValidationResult> {
    const project = createValidationProject();

    // Load type definitions into the virtual file system
    loadTypeDefinitions(project, options);

    // Add the script to validate
    const sourceFile = addScriptToProject(project, script);

    // Collect all errors
    const typeErrors = extractTypeErrors(project);
    const controlStructureErrors = validateNoControlStructures(sourceFile);

    const errors = [...typeErrors, ...controlStructureErrors];

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}
