import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from '@modelcontextprotocol/sdk/types.js';
import type { Db } from './db/client.js';
import { createRepositories } from './repository/index.js';
import type { ToolContext, ToolDefinition } from './tools/define-tool.js';
import { TOOLS } from './tools/index.js';

export const SERVER_NAME = 'interview';
export const SERVER_VERSION = '0.1.0';

/**
 * Builds the MCP server. Tool handlers are set on the underlying Server instead of McpServer.registerTool,
 * because registerTool validates input itself and its error text would bypass our VALIDATION error format.
 */
export function createServer(db: Db, tools: readonly ToolDefinition[] = TOOLS): McpServer {
  const mcp = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION }, { capabilities: { tools: {} } });
  const ctx: ToolContext = { repos: createRepositories(db) };
  const byName = new Map(tools.map((tool) => [tool.name, tool]));

  mcp.server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: tools.map((tool) => tool.listing) }));

  mcp.server.setRequestHandler(CallToolRequestSchema, (request) => {
    const tool = byName.get(request.params.name);
    if (!tool) throw new McpError(ErrorCode.InvalidParams, `Unknown tool: ${request.params.name}`);
    try {
      return tool.call(request.params.arguments, ctx);
    } catch (error) {
      console.error(`[interview-mcp] ${tool.name} failed:`, error);
      throw new McpError(ErrorCode.InternalError, `Internal error in ${tool.name}`);
    }
  });

  return mcp;
}
