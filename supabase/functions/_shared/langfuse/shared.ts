// Shared Langfuse client and tracing utilities
// Base types and Tracer class used across all provider-specific implementations

import { Langfuse } from "npm:langfuse@3";

// =============================================================================
// Langfuse Client
// =============================================================================

let _langfuse: Langfuse | null = null;

export function getLangfuse(): Langfuse {
  if (!_langfuse) {
    _langfuse = new Langfuse({
      publicKey: Deno.env.get("LANGFUSE_PUBLIC_KEY") ?? "",
      secretKey: Deno.env.get("LANGFUSE_SECRET_KEY") ?? "",
      baseUrl: Deno.env.get("LANGFUSE_HOST") ?? "https://cloud.langfuse.com",
    });
  }
  return _langfuse;
}

// =============================================================================
// Shared Types
// =============================================================================

export interface Usage {
  input: number;
  output: number;
  total: number;
}

export interface TraceOptions {
  name: string;
  userId?: string;
  sessionId?: string;
  input?: unknown;
  metadata?: Record<string, unknown>;
  tags?: string[];
}

export type TextContent = { type: "text"; text: string };
export type ImageContent = {
  type: "image";
  source: { type: "base64" | "url"; media_type: string; data?: string; url?: string };
};
export type MessageContent = string | Array<TextContent | ImageContent>;

export interface Message {
  role: string;
  content: MessageContent;
}

// JSON Schema for structured output
export interface JSONSchema {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
}

// =============================================================================
// Tracer Class
// =============================================================================

export class Tracer {
  private langfuse = getLangfuse();
  private trace: ReturnType<Langfuse["trace"]>;

  constructor(options: TraceOptions) {
    this.trace = this.langfuse.trace({
      name: options.name,
      userId: options.userId,
      sessionId: options.sessionId,
      input: options.input,
      metadata: options.metadata,
      tags: options.tags,
    });
  }

  get id() {
    return this.trace.id;
  }

  span(name: string, input?: unknown) {
    return this.trace.span({ name, input });
  }

  generation(name: string, model: string, input: unknown, params?: Record<string, unknown>) {
    return this.trace.generation({ name, model, input, modelParameters: params });
  }

  event(name: string, metadata?: Record<string, unknown>) {
    this.trace.event({ name, metadata });
  }

  setOutput(output: unknown) {
    this.trace.update({ output });
  }

  setError(error: Error | string) {
    try {
      const errorMessage = typeof error === "string" ? error : error.message;
      const errorStack = typeof error === "string" ? undefined : error.stack;
      this.trace.update({
        output: { error: errorMessage },
        metadata: { status: "error", error_stack: errorStack },
      });
    } catch (e) {
      console.error("[Langfuse] Failed to log error:", e);
    }
  }

  async flush() {
    try {
      await this.langfuse.flushAsync();
    } catch (error) {
      console.error("[Langfuse] Failed to flush:", error);
    }
  }
}

// =============================================================================
// Utility
// =============================================================================

export function withTrace<T>(options: TraceOptions, fn: (tracer: Tracer) => Promise<T>): Promise<T> {
  const tracer = new Tracer(options);
  return fn(tracer).finally(() => tracer.flush());
}

// =============================================================================
// Fetch with Retry
// =============================================================================

const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504]);
const MAX_RETRY_DELAY_MS = 30_000;

export interface RetryOptions {
  maxRetries?: number;
  initialDelayMs?: number;
}

/**
 * fetch() wrapper with exponential backoff for rate limits and transient errors.
 *
 * Retries on 429, 500, 502, 503, 504. Respects the Retry-After header.
 * Non-retryable status codes (400, 401, 403 …) are returned as-is on the first attempt.
 * After exhausting retries the final (failed) response is returned so the caller
 * can still read the body and build a useful error message.
 *
 * Defaults: 3 retries, 1 s initial delay, 30 s cap.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  { maxRetries = 3, initialDelayMs = 1_000 }: RetryOptions = {}
): Promise<Response> {
  let attempt = 0;

  while (true) {
    const response = await fetch(url, init);

    if (!RETRYABLE_STATUS_CODES.has(response.status) || attempt >= maxRetries) {
      return response;
    }

    // Drain the body so the underlying connection can be reused.
    await response.body?.cancel();

    const retryAfter = response.headers.get("retry-after");
    let delayMs: number;

    if (retryAfter) {
      const seconds = Number(retryAfter);
      // Retry-After is either a delta-seconds value or an HTTP-date string.
      delayMs = isNaN(seconds)
        ? Math.max(0, new Date(retryAfter).getTime() - Date.now())
        : seconds * 1_000;
    } else {
      // Exponential backoff with ±25 % jitter.
      const base = initialDelayMs * Math.pow(2, attempt);
      delayMs = base * (0.75 + Math.random() * 0.5);
    }

    delayMs = Math.min(delayMs, MAX_RETRY_DELAY_MS);
    attempt++;

    console.warn(
      `[fetchWithRetry] HTTP ${response.status} — retrying in ${Math.round(delayMs)} ms (attempt ${attempt}/${maxRetries})`
    );
    await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
  }
}

