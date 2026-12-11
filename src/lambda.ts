// AWS Lambda entrypoint (Function URL or API Gateway HTTP API, payload format 2.0).
// Stateless: every request builds a fresh MCP server + transport, handles one message, and throws them away.
// Never log headers or request bodies here: they contain the caller's token.
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { runWithToken } from "./context.ts";
import { createServer } from "./server.ts";

type Result = APIGatewayProxyStructuredResultV2;

function json(statusCode: number, body: unknown, headers: Record<string, string> = {}): Result {
  return { statusCode, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) };
}

/** A JSON-RPC style error body, which is what MCP clients expect to parse. */
function rpcError(statusCode: number, code: number, message: string, headers: Record<string, string> = {}): Result {
  return json(statusCode, { jsonrpc: "2.0", error: { code, message }, id: null }, headers);
}

/** Pull the caller's Izzy token out of "Authorization: Bearer <token>". */
function bearerToken(event: APIGatewayProxyEventV2): string | undefined {
  const header = event.headers?.authorization;
  return header?.match(/^Bearer\s+(\S+)$/i)?.[1];
}

/** Rebuild a standard web Request from the Lambda event so the SDK's web-standard transport can read it. */
function toRequest(event: APIGatewayProxyEventV2): Request {
  const url = `https://${event.requestContext.domainName}${event.rawPath}${
    event.rawQueryString ? `?${event.rawQueryString}` : ""
  }`;

  const headers = new Headers();
  for (const [name, value] of Object.entries(event.headers ?? {})) {
    // content-length / host are recomputed from the rebuilt request.
    if (value !== undefined && name !== "content-length" && name !== "host") headers.set(name, value);
  }

  const body =
    event.body === undefined ? undefined : event.isBase64Encoded ? Buffer.from(event.body, "base64") : event.body;

  return new Request(url, { method: event.requestContext.http.method, headers, body });
}

export async function handler(event: APIGatewayProxyEventV2): Promise<Result> {
  const method = event.requestContext.http.method;
  const path = event.rawPath;

  if (method === "GET" && path.endsWith("/health")) return json(200, { ok: true });
  if (!path.endsWith("/mcp")) return json(404, { error: "Not found" });

  // Stateless JSON mode has no server-to-client stream, so only POST is meaningful.
  if (method !== "POST") return rpcError(405, -32000, "Method not allowed", { allow: "POST" });

  // Reject anonymous traffic before any MCP work happens. The Izzy API itself decides if the token is valid.
  const token = bearerToken(event);
  if (!token) {
    return rpcError(401, -32001, "Missing bearer token. Send your Izzy token as 'Authorization: Bearer <token>'.", {
      "www-authenticate": 'Bearer realm="izzy-mcp"',
    });
  }

  const server = createServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless: no session ids, nothing to remember between requests
    enableJsonResponse: true, // plain JSON replies instead of an SSE stream
  });

  try {
    await server.connect(transport);
    // Everything the request triggers (tool handler -> api.ts) can read this token via currentToken().
    const response = await runWithToken(token, () => transport.handleRequest(toRequest(event)));
    return {
      statusCode: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    };
  } catch (err) {
    console.error("MCP request failed:", err instanceof Error ? err.message : String(err));
    return rpcError(500, -32603, "Internal server error");
  } finally {
    await transport.close().catch(() => {});
    await server.close().catch(() => {});
  }
}