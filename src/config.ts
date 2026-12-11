// Central place for env configuration. Fails fast with a clear message if something is missing.

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const config = {
  /** Base URL of the Izzy Africa API (no trailing slash). */
  apiBaseUrl: (process.env.IZZY_API_URL?.trim() || "https://api.izzy.africa").replace(/\/+$/, ""),
  /** Bearer token sent as `Authorization: Bearer <token>` on every API call. */
  apiToken: (process.env.IZZY_API_TOKEN?.trim()),
  /** Per-request timeout in milliseconds. */
  requestTimeoutMs: Number(process.env.IZZY_API_TIMEOUT_MS ?? 15_000),
} as const;