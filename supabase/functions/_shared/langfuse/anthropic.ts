// Anthropic-specific Langfuse tracing utilities

import type { Tracer, Usage, Message, JSONSchema } from "./shared.ts";
import { fetchWithRetry } from "./shared.ts";

// Re-export shared types and classes for convenience
export { Tracer, withTrace } from "./shared.ts";
export type { Usage, Message, JSONSchema, TraceOptions, TextContent, ImageContent, MessageContent } from "./shared.ts";

// =============================================================================
// Anthropic LLM Call Options
// =============================================================================

export interface LLMCallOptionsAnthropic {
  model: string;
  messages: Message[];
  maxTokens?: number;
  temperature?: number;
  /** Optional JSON schema for structured output */
  schema?: JSONSchema;
}

interface StreamState {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

// =============================================================================
// Anthropic Text Completion
// =============================================================================

/**
 * Unified Anthropic LLM call with optional structured output support
 * 
 * @example Basic text completion
 * ```ts
 * const { text } = await traceLLMAnthropic(tracer, {
 *   model: "claude-sonnet-4-5",
 *   messages: [{ role: "user", content: "Hello" }],
 * });
 * ```
 * 
 * @example Structured output with native JSON schema
 * ```ts
 * const { data } = await traceLLMAnthropic(tracer, {
 *   model: "claude-sonnet-4-5",
 *   messages: [{ role: "user", content: "Extract: John (john@example.com)" }],
 *   schema: {
 *     type: "object",
 *     properties: {
 *       name: { type: "string" },
 *       email: { type: "string" },
 *     },
 *     required: ["name", "email"],
 *   },
 * });
 * // data = { name: "John", email: "john@example.com" }
 * ```
 */
export async function traceLLMAnthropic<T = unknown>(
  tracer: Tracer,
  options: LLMCallOptionsAnthropic
): Promise<{ text: string; usage: Usage; data?: T }> {
  const { model, messages, maxTokens, temperature = 0.7, schema } = options;
  const isStructured = !!schema;

  const generation = tracer.generation(
    `anthropic-${isStructured ? "structured" : "completion"}`,
    model,
    messages,
    {
      ...(maxTokens !== undefined && { max_tokens: maxTokens }),
      temperature,
      ...(isStructured && { response_format: "json" }),
    }
  );

  const startTime = Date.now();

  try {
    const body: any = {
      model,
      max_tokens: maxTokens ?? 8192, // Anthropic requires max_tokens
      temperature,
      messages,
    };

    // Native structured outputs via output_config (GA Jan 2026)
    if (schema) {
      body.output_config = {
        format: {
          type: "json_schema",
          schema: schema,
        },
      };
    }

    const response = await fetchWithRetry("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") ?? "",
        "anthropic-version": "2025-01-01",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[traceLLMAnthropic] Anthropic API error (${response.status}):`, errorText);
      throw new Error(`Anthropic API error (${response.status}): ${errorText}`);
    }

    const responseData = await response.json();
    const text = responseData.content?.[0]?.text ?? "";
    const usage = {
      input: responseData.usage?.input_tokens ?? 0,
      output: responseData.usage?.output_tokens ?? 0,
      total: (responseData.usage?.input_tokens ?? 0) + (responseData.usage?.output_tokens ?? 0),
    };
    const finishReason = responseData.stop_reason;

    // Parse structured output if schema was provided
    let data: T | undefined;
    if (isStructured && text) {
      try {
        data = JSON.parse(text) as T;
      } catch (parseError) {
        // Check if response was truncated
        const wasTruncated = finishReason === 'max_tokens';
        if (wasTruncated) {
          throw new Error(`Structured output was truncated (finishReason: ${finishReason}). Increase maxTokens.`);
        }
        throw parseError;
      }
    }

    generation.end({
      output: data ?? text,
      usage,
      metadata: { 
        latencyMs: Date.now() - startTime, 
        finishReason,
        ...(isStructured && { structured: true }),
      },
    });

    return { text, usage, data };
  } catch (error) {
    generation.end({
      output: { error: error.message },
      metadata: { latencyMs: Date.now() - startTime, status: "error" },
    });
    throw error;
  }
}

/**
 * Streaming Anthropic LLM call
 */
export async function streamLLMAnthropic(
  tracer: Tracer,
  options: LLMCallOptionsAnthropic
): Promise<ReadableStream<Uint8Array>> {
  const { model, messages, maxTokens, temperature = 0.7 } = options;

  const generation = tracer.generation(`anthropic-stream`, model, messages, {
    ...(maxTokens !== undefined && { max_tokens: maxTokens }),
    temperature,
    stream: true,
  });

  const startTime = Date.now();
  const state: StreamState = { text: "", inputTokens: 0, outputTokens: 0 };

  try {
    const response = await fetchWithRetry("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") ?? "",
        "anthropic-version": "2025-01-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens ?? 8192,
        temperature,
        messages,
        stream: true,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[streamLLMAnthropic] Anthropic streaming API error (${response.status}):`, errorText);
      throw new Error(`Anthropic streaming API error (${response.status}): ${errorText}`);
    }

    if (!response.body) throw new Error("No response body");

    const transformStream = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        try {
          const text = new TextDecoder().decode(chunk);
          const lines = text.split("\n").filter((l) => l.startsWith("data: "));
          for (const line of lines) {
            const data = line.slice(6);
            if (data === "[DONE]") continue;
            try {
              const json = JSON.parse(data);
              if (json.type === "content_block_delta") state.text += json.delta?.text ?? "";
              if (json.type === "message_delta" && json.usage) state.outputTokens = json.usage.output_tokens ?? 0;
              if (json.type === "message_start" && json.message?.usage) state.inputTokens = json.message.usage.input_tokens ?? 0;
            } catch {
              // Skip non-JSON lines
            }
          }
          controller.enqueue(chunk);
        } catch (error) {
          console.error(`[streamLLMAnthropic] Error in transform:`, error);
          controller.error(error);
        }
      },
      flush() {
        try {
          const outputTokens = state.outputTokens || Math.ceil(state.text.length / 4);
          generation.end({
            output: state.text,
            usage: { input: state.inputTokens, output: outputTokens, total: state.inputTokens + outputTokens },
            metadata: { latencyMs: Date.now() - startTime, streamed: true },
          });
          tracer.flush();
        } catch (error) {
          console.error(`[streamLLMAnthropic] Error in flush:`, error);
        }
      },
    });

    return response.body.pipeThrough(transformStream);
  } catch (error) {
    generation.end({
      output: { error: error.message },
      metadata: { latencyMs: Date.now() - startTime, status: "error" },
    });
    throw error;
  }
}

// =============================================================================
// Anthropic with Tools
// =============================================================================

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  function: {
    name: string;
    arguments: string; // JSON string of arguments
  };
}

export interface LLMWithToolsOptionsAnthropic {
  model: string;
  messages: Array<{ role: string; content: unknown; tool_call_id?: string }>;
  tools: ToolDefinition[];
  maxTokens?: number;
  temperature?: number;
}

export interface LLMWithToolsResult {
  message: {
    role: string;
    content: string | null;
    tool_calls?: ToolCall[];
  };
  finishReason: string;
  usage: Usage;
}

/**
 * Call Anthropic LLM with tools support
 * 
 * @example
 * ```ts
 * const result = await traceLLMWithToolsAnthropic(tracer, 'weather-agent', {
 *   model: 'claude-sonnet-4-5',
 *   messages: [{ role: 'user', content: 'What is the weather in SF?' }],
 *   tools: [{
 *     name: 'get_weather',
 *     description: 'Get weather for a location',
 *     parameters: { type: 'object', properties: { location: { type: 'string' } }, required: ['location'] },
 *   }],
 * });
 * 
 * if (result.message.tool_calls) {
 *   for (const call of result.message.tool_calls) {
 *     const args = JSON.parse(call.function.arguments);
 *     // Execute tool and continue conversation...
 *   }
 * }
 * ```
 */
export async function traceLLMWithToolsAnthropic(
  tracer: Tracer,
  name: string,
  options: LLMWithToolsOptionsAnthropic
): Promise<LLMWithToolsResult> {
  const { model, messages, tools, maxTokens, temperature = 0.7 } = options;

  const generation = tracer.generation(name, model, { messages, tools }, {
    ...(maxTokens !== undefined && { max_tokens: maxTokens }),
    temperature,
    provider: 'anthropic',
  });

  const startTime = Date.now();

  try {
    // Convert tool results to Anthropic format
    const transformedMessages = messages.map(m => {
      if (m.tool_call_id) {
        return {
          role: 'user',
          content: [{
            type: 'tool_result',
            tool_use_id: m.tool_call_id,
            content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content),
          }],
        };
      }
      return m;
    });

    const response = await fetchWithRetry('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': Deno.env.get('ANTHROPIC_API_KEY') ?? '',
        'anthropic-version': '2025-01-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens ?? 8192,
        temperature,
        messages: transformedMessages,
        tools: tools.map(t => ({
          name: t.name,
          description: t.description,
          input_schema: t.parameters,
        })),
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Anthropic API error (${response.status}): ${errorText}`);
    }

    const data = await response.json();

    // Parse Anthropic response
    const content = data.content || [];
    const textBlocks = content.filter((c: any) => c.type === 'text');
    const toolUseBlocks = content.filter((c: any) => c.type === 'tool_use');

    // Convert Anthropic tool_use blocks to OpenAI-compatible format
    const toolCalls: ToolCall[] = toolUseBlocks.map((block: any) => ({
      id: block.id,
      function: {
        name: block.name,
        arguments: JSON.stringify(block.input),
      },
    }));

    const result: LLMWithToolsResult = {
      message: {
        role: 'assistant',
        content: textBlocks.map((b: any) => b.text).join('') || null,
        tool_calls: toolCalls.length > 0 ? toolCalls : undefined,
      },
      finishReason: data.stop_reason === 'tool_use' ? 'tool_calls' : data.stop_reason,
      usage: {
        input: data.usage?.input_tokens ?? 0,
        output: data.usage?.output_tokens ?? 0,
        total: (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0),
      },
    };

    generation.end({
      output: result.message,
      usage: result.usage,
      metadata: { latencyMs: Date.now() - startTime, finishReason: result.finishReason },
    });

    return result;
  } catch (error) {
    generation.end({
      output: { error: error instanceof Error ? error.message : String(error) },
      metadata: { latencyMs: Date.now() - startTime, status: 'error' },
    });
    throw error;
  }
}
