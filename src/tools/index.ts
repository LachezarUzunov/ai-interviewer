import type { ToolDefinition } from './define-tool.js';
import { endSessionTool } from './end-session.js';
import { exportReportTool } from './export-report.js';
import { getHistoryTool } from './get-history.js';
import { getWeaknessesTool } from './get-weaknesses.js';
import { saveEvaluationTool } from './save-evaluation.js';
import { saveJobPostingTool } from './save-job-posting.js';
import { saveTurnTool } from './save-turn.js';
import { startSessionTool } from './start-session.js';

/** Every tool the server exposes, in listing order. */
export const TOOLS: readonly ToolDefinition[] = [
  saveJobPostingTool,
  startSessionTool,
  saveTurnTool,
  saveEvaluationTool,
  endSessionTool,
  getHistoryTool,
  getWeaknessesTool,
  exportReportTool,
];
