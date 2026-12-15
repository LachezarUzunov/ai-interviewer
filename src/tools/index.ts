import type { ToolDefinition } from './define-tool.js';
import { saveJobPostingTool } from './save-job-posting.js';

/** Every tool the server exposes, in listing order. */
export const TOOLS: readonly ToolDefinition[] = [saveJobPostingTool];
