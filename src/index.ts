// stdio entrypoint for local MCP clients (Claude Desktop, Claude Code, Cursor, Inspector).
// IMPORTANT: never write to stdout (console.log) here, it carries the protocol. Use console.error.
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.ts";
import { config } from "./config.ts";

if (!config.apiToken) {
  console.error("Missing required environment variable: IZZY_API_TOKEN");
  process.exit(1);
}

const server = createServer();
await server.connect(new StdioServerTransport());
console.error("izzy-ticketing-mcp running on stdio");