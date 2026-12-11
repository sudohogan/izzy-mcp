import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { ApiError } from "../api.ts";

/** Successful tool result: readable text plus structured data when the payload is an object. */
export function ok(data: unknown, summary?: string): CallToolResult {
  const json = JSON.stringify(data, null, 2);
  return {
    content: [{ type: "text", text: summary ? `${summary}\n\n${json}` : json }],
    ...(data && typeof data === "object" && !Array.isArray(data)
      ? { structuredContent: data as Record<string, unknown> }
      : {}),
  };
}

/** Failed tool result. isError lets the model see what went wrong and correct itself. */
export function fail(message: string): CallToolResult {
  return { isError: true, content: [{ type: "text", text: message }] };
}

/** Node's fetch throws a bare "fetch failed"; the useful detail is in err.cause. */
function describeError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = (err as Error & { cause?: unknown }).cause;
  if (cause instanceof Error) {
    const code = (cause as NodeJS.ErrnoException).code;
    return `${err.message}: ${code ? `${code} - ` : ""}${cause.message}`;
  }
  return err.message;
}

/** Run a tool body; turn thrown errors into MCP tool errors instead of crashing the call. */
export async function run(fn: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError) {
      return fail(`${err.message}${err.body && typeof err.body === "object" ? `\n${JSON.stringify(err.body)}` : ""}`);
    }
    if (err instanceof DOMException && err.name === "TimeoutError") {
      return fail("The Izzy Africa API did not respond in time. Try again.");
    }
    return fail(describeError(err));
  }
}

/** Drop undefined and empty-string values (recursively for plain objects) before sending to the API. */
export function compact<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || value === "") continue;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const nested = compact(value as Record<string, unknown>);
      if (Object.keys(nested).length === 0) continue;
      out[key] = nested;
    } else {
      out[key] = value;
    }
  }
  return out as Partial<T>;
}