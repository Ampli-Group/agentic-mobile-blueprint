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

