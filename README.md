# ticketing-mcp

An MCP (Model Context Protocol) server, written in TypeScript, that lets AI clients (Claude, Cursor, etc.) manage your event ticketing platform: create events, ticket tiers, discount codes, check people in, and read sales.

## Layout

```
src/
  config.ts        env vars (fails fast if missing)
  api.ts           fetch wrapper for YOUR platform's REST API
  server.ts        builds the McpServer, registers all tools
  index.ts         stdio entrypoint (local clients)
  http.ts          Streamable HTTP entrypoint (remote clients, bearer-auth protected)
  tools/
    helpers.ts     ok()/run() result + error helpers
    events.ts      create/list/get/update/publish/cancel event
    tickets.ts     ticket types, discount codes, attendees, check-in, sales
scripts/smoke.mjs  end-to-end test against a mock API
```

## Setup

```bash
npm install
cp .env.example .env     # fill in TICKETING_API_URL and TICKETING_API_KEY
npm run build
node scripts/smoke.mjs   # sanity check (uses a mock API, no real data touched)
```

## 1. Map the tools to your real API (the main job)

Every tool calls your REST API through `src/api.ts`. The paths and payloads in `src/tools/*.ts` are placeholders
(`POST /events`, `POST /events/:id/tickets`, ...). For each tool, change:

- the path and HTTP method,
- the Zod `inputSchema` fields to match what your API accepts,
- nothing else — `run()` already turns API failures into proper MCP errors.

Use a **dedicated service credential** for `TICKETING_API_KEY`, scoped to only what the tools need.

## 2. Try it with MCP Inspector

```bash
TICKETING_API_URL=... TICKETING_API_KEY=... npm run inspect
```

## 3. Connect a client

**Claude Code (stdio):**
```bash
claude mcp add ticketing -e TICKETING_API_URL=https://api.yourplatform.com/v1 -e TICKETING_API_KEY=xxx -- node /absolute/path/to/ticketing-mcp/dist/index.js
```

**Claude Desktop** — `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "ticketing": {
      "command": "node",
      "args": ["/absolute/path/to/ticketing-mcp/dist/index.js"],
      "env": { "TICKETING_API_URL": "https://api.yourplatform.com/v1", "TICKETING_API_KEY": "xxx" }
    }
  }
}
```

**Remote (HTTP)** — run `npm run start:http` (needs `MCP_AUTH_TOKEN`), then:
```bash
claude mcp add --transport http ticketing https://mcp.yourdomain.com/mcp --header "Authorization: Bearer <MCP_AUTH_TOKEN>"
```

## 4. Deploy the HTTP version

Docker example:

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev
ENV PORT=3000
EXPOSE 3000
CMD ["node", "dist/http.js"]
```

Put it behind HTTPS (Nginx/Caddy/ALB). Health check: `GET /health`.

## Design notes

- **Stateless HTTP**: a fresh server+transport per request, so it scales horizontally with no sticky sessions.
- **Tool annotations** (`readOnlyHint`, `destructiveHint`) let clients ask for approval before risky calls.
- **`cancel_event` requires `confirm: true`** as a second guard on top of client approval.
- **Never `console.log` in stdio mode** — stdout is the protocol channel. Use `console.error`.
- **Money in minor units** (kobo/cents) to avoid float bugs.

## Ideas to add next

Refunds, resend ticket email, transfer ticket, bulk-create ticket types, MCP *resources* (e.g. `event://{id}` read-only views) and *prompts* (e.g. "launch an event" workflow).
