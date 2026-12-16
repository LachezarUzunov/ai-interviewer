import type { CallToolResult, Tool, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { ToolError } from '../domain/errors.js';
import type { Repositories } from '../repository/index.js';

export interface ToolContext {
  repos: Repositories;
}

export interface ToolSpec<I extends z.ZodObject, O extends z.ZodObject> {
  name: string;
  title: string;
  /** Written for the model: what it does, when to call it, what to call next. Max 3 sentences. */
  description: string;
  inputSchema: I;
  outputSchema: O;
  /** Hint for input that fails inputSchema. Defaults to a generic one. */
  validationHint?: string;
  annotations?: ToolAnnotations;
  handler: (input: z.output<I>, ctx: ToolContext) => z.input<O>;
}

/** A tool with its types erased, ready to list and call. */
export interface ToolDefinition {
  name: string;
  /** The entry for tools/list, with JSON Schema generated from the zod schemas. */
  listing: Tool;
  call: (args: unknown, ctx: ToolContext) => CallToolResult;
}

export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.length > 0 ? issue.path.join('.') : '(root)'}: ${issue.message}`)
    .join('; ');
}

export function errorResult(error: ToolError): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(error.toJSON()) }], isError: true };
}

function toObjectJsonSchema(schema: z.ZodObject, io: 'input' | 'output'): Tool['inputSchema'] {
  const { $schema: _ignored, properties, ...json } = z.toJSONSchema(schema, { target: 'draft-2020-12', io });
  // A zod object's properties are always object schemas, never the boolean form JSON Schema allows.
  return { ...json, type: 'object', properties: (properties ?? {}) as Record<string, object> };
}

/**
 * Wraps a typed tool spec: parses input with zod (errors become VALIDATION with the field path),
 * runs the handler, validates the output and returns it as structuredContent plus the same JSON as text.
 * ToolError becomes an `isError: true` result; anything else is a server bug and is rethrown.
 */
export function defineTool<I extends z.ZodObject, O extends z.ZodObject>(spec: ToolSpec<I, O>): ToolDefinition {
  const listing: Tool = {
    name: spec.name,
    title: spec.title,
    description: spec.description,
    inputSchema: toObjectJsonSchema(spec.inputSchema, 'input'),
    outputSchema: toObjectJsonSchema(spec.outputSchema, 'output'),
    ...(spec.annotations ? { annotations: spec.annotations } : {}),
  };

  return {
    name: spec.name,
    listing,
    call(args, ctx) {
      const parsed = spec.inputSchema.safeParse(args ?? {});
      if (!parsed.success) {
        return errorResult(
          new ToolError(
            'VALIDATION',
            formatZodError(parsed.error),
            spec.validationHint ?? `Fix the listed fields and call ${spec.name} again.`,
          ),
        );
      }
      let raw: z.input<O>;
      try {
        raw = spec.handler(parsed.data, ctx);
      } catch (error) {
        if (error instanceof ToolError) return errorResult(error);
        throw error;
      }
      const output: Record<string, unknown> = spec.outputSchema.parse(raw);
      return { content: [{ type: 'text', text: JSON.stringify(output) }], structuredContent: output };
    },
  };
}
