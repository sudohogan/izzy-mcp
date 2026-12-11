import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerEventTools } from "./tools/events.ts";
import { registerTicketTools } from "./tools/tickets.ts";

/** Build a fully configured MCP server. Register new tool groups here. */
export function createServer(): McpServer {
  const server = new McpServer(
    { name: "izzy-ticketing-mcp", version: "0.1.0" },
    {
      instructions:
        "Tools for managing events and tickets on Izzy Africa. Create the event first, then add tickets to it using the returned event _id.",
    },
  );
  registerEventTools(server);
  registerTicketTools(server);
  return server;
}