import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Per-request context: a "backpack" that travels with one request through every async call it makes.
 * lambda.ts puts the caller's Izzy token in; api.ts (deep inside a tool) reads it out.
 * Two requests running at the same time each get their own backpack, so tokens can never leak between callers.
 */
interface RequestContext {
  token: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** Run `fn` with `token` available to everything it calls, directly or indirectly. */
export function runWithToken<T>(token: string, fn: () => Promise<T>): Promise<T> {
  return storage.run({ token }, fn);
}

/** The caller's token for the request currently being handled, or undefined outside a request (e.g. stdio mode). */
export function currentToken(): string | undefined {
  return storage.getStore()?.token;
}