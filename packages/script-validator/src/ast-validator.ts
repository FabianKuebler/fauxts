/**
 * AST-based validation for prohibited control structures
 */

import { SourceFile, SyntaxKind, Node } from 'ts-morph';
import type { ValidationError } from './types.js';

/**
 * Control structures that are not allowed in the workflow DSL.
 * The DSL should be linear data flow only - branching is handled
 * by n8n nodes like IF, Switch, Merge, etc.
 */
const PROHIBITED_SYNTAX_KINDS = [
  SyntaxKind.IfStatement,           // if (...) { }
  SyntaxKind.ForStatement,          // for (...) { }
  SyntaxKind.ForInStatement,        // for (x in y) { }
  SyntaxKind.ForOfStatement,        // for (x of y) { }
  SyntaxKind.WhileStatement,        // while (...) { }
  SyntaxKind.DoStatement,           // do { } while (...)
  SyntaxKind.SwitchStatement,       // switch (...) { } (JS switch, not n8n.switch)
  SyntaxKind.ConditionalExpression, // ternary: a ? b : c
  SyntaxKind.TryStatement,          // try { } catch { }
] as const;

/**
 * Human-readable names for prohibited syntax kinds
 */
const SYNTAX_NAMES: Record<number, string> = {
  [SyntaxKind.IfStatement]: 'if statement',
  [SyntaxKind.ForStatement]: 'for loop',
  [SyntaxKind.ForInStatement]: 'for...in loop',
  [SyntaxKind.ForOfStatement]: 'for...of loop',
  [SyntaxKind.WhileStatement]: 'while loop',
  [SyntaxKind.DoStatement]: 'do...while loop',
  [SyntaxKind.SwitchStatement]: 'switch statement',
  [SyntaxKind.ConditionalExpression]: 'ternary expression',
  [SyntaxKind.TryStatement]: 'try/catch block',
};

/**
 * Line offset to account for wrapper imports added during type checking.
 * The script is wrapped with 4 lines of imports before validation.
 */
const WRAPPER_LINE_OFFSET = 4;

/**
 * Validates that the source file contains no prohibited control structures.
 *
 * The workflow DSL is designed to be a linear data flow language where
 * branching logic is expressed through n8n nodes (IF, Switch, etc.),
 * not JavaScript control structures.
 */
export function validateNoControlStructures(sourceFile: SourceFile): ValidationError[] {
  const errors: ValidationError[] = [];
  const prohibitedSet = new Set<number>(PROHIBITED_SYNTAX_KINDS);

  sourceFile.forEachDescendant((node: Node) => {
    const kind = node.getKind();

    if (prohibitedSet.has(kind)) {
      const name = SYNTAX_NAMES[kind] ?? node.getKindName();
      const startLine = node.getStartLineNumber();
      // Adjust for wrapper imports
      const adjustedLine = Math.max(1, startLine - WRAPPER_LINE_OFFSET);

      errors.push({
        type: 'control-structure',
        message: `Control structure "${name}" is not allowed in workflow DSL. Use n8n nodes (IF, Switch, Merge) for branching logic.`,
        line: adjustedLine,
        column: 0,
      });
    }
  });

  return errors;
}
