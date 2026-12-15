export const TOOL_ERROR_CODES = ['NOT_FOUND', 'INVALID_STATE', 'VALIDATION', 'CONFLICT'] as const;
export type ToolErrorCode = (typeof TOOL_ERROR_CODES)[number];

/** An expected, agent-facing failure. The tool wrapper turns it into an `isError: true` result. */
export class ToolError extends Error {
  readonly code: ToolErrorCode;
  readonly hint: string;

  constructor(code: ToolErrorCode, message: string, hint: string) {
    super(message);
    this.name = 'ToolError';
    this.code = code;
    this.hint = hint;
  }

  toJSON(): { error: { code: ToolErrorCode; message: string; hint: string } } {
    return { error: { code: this.code, message: this.message, hint: this.hint } };
  }
}
