// OpenAI-specific Langfuse tracing utilities

import type { Tracer, Usage, Message, TextContent, ImageContent, JSONSchema } from "./shared.ts";
import { fetchWithRetry } from "./shared.ts";

// Re-export shared types and classes for convenience
export { Tracer, withTrace } from "./shared.ts";
export type { Usage, Message, JSONSchema, TraceOptions, TextContent, ImageContent, MessageContent } from "./shared.ts";

// =============================================================================
// OpenAI Image Model Pricing (per 1M tokens, USD)
// =============================================================================

const OPENAI_IMAGE_MODEL_PRICING: Record<string, { input: number; output: number }> = {
  "gpt-image-1.5":        { input: 8.00,  output: 32.00 },
  "gpt-image-1":          { input: 10.00, output: 40.00 },
  "gpt-image-1-mini":     { input: 2.50,  output: 8.00 },
};

function calculateImageCostDetails(model: string, usage: { input: number; output: number }): { input: number; output: number; total: number } | undefined {
  const pricing = OPENAI_IMAGE_MODEL_PRICING[model];
  if (!pricing) return undefined;
  const inputCost = (usage.input / 1_000_000) * pricing.input;
  const outputCost = (usage.output / 1_000_000) * pricing.output;
  return { input: inputCost, output: outputCost, total: inputCost + outputCost };
}

// =============================================================================
// OpenAI LLM Call Options
// =============================================================================

export interface LLMCallOptionsOpenAI {
  model: string;
  messages: Message[];
  maxTokens?: number;
  temperature?: number;
  /** Optional JSON schema for structured output */
  schema?: JSONSchema;
  /** Optional name for the schema */
  schemaName?: string;
}

interface StreamState {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

// =============================================================================
// OpenAI Text Completion
// =============================================================================

/**
 * Unified OpenAI LLM call with optional structured output support
 * 
 * @example Basic text completion
 * ```ts
 * const { text } = await traceLLMOpenAI(tracer, {
 *   model: "gpt-4o",
 *   messages: [{ role: "user", content: "Hello" }],
 * });
 * ```
 * 
 * @example Structured output with native JSON schema
 * ```ts
 * const { data } = await traceLLMOpenAI(tracer, {
 *   model: "gpt-4o",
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
export async function traceLLMOpenAI<T = unknown>(
  tracer: Tracer,
  options: LLMCallOptionsOpenAI
): Promise<{ text: string; usage: Usage; data?: T }> {
  const { model, messages, maxTokens, temperature = 0.7, schema, schemaName } = options;
  const isStructured = !!schema;

  const generation = tracer.generation(
    `openai-${isStructured ? "structured" : "completion"}`,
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
    // Transform messages to OpenAI format (convert image content)
    const transformedMessages = messages.map((m) => {
      if (typeof m.content === "string") {
        return m;
      }
      // Transform array content (images + text)
      const parts = (m.content as Array<TextContent | ImageContent>).map((item) => {
        if (item.type === "text") {
          return { type: "text", text: item.text };
        }
        if (item.type === "image" && item.source.type === "base64") {
          // Convert to OpenAI's image_url format with data URI
          return {
            type: "image_url",
            image_url: {
              url: `data:${item.source.media_type};base64,${item.source.data}`,
            },
          };
        }
        return item;
      });
      return { ...m, content: parts };
    });

    const body: any = {
      model,
      ...(maxTokens !== undefined && { max_tokens: maxTokens }),
      temperature,
      messages: transformedMessages,
    };

    // Native structured outputs via response_format
    if (schema) {
      body.response_format = {
        type: "json_schema",
        json_schema: {
          name: schemaName ?? "response",
          schema: schema,
          strict: true,
        },
      };
    }

    const response = await fetchWithRetry("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[traceLLMOpenAI] OpenAI API error (${response.status}):`, errorText);
      throw new Error(`OpenAI API error (${response.status}): ${errorText}`);
    }

    const responseData = await response.json();
    const text = responseData.choices?.[0]?.message?.content ?? "";
    const usage = {
      input: responseData.usage?.prompt_tokens ?? 0,
      output: responseData.usage?.completion_tokens ?? 0,
      total: responseData.usage?.total_tokens ?? 0,
    };
    const finishReason = responseData.choices?.[0]?.finish_reason;

    // Parse structured output if schema was provided
    let data: T | undefined;
    if (isStructured && text) {
      try {
        data = JSON.parse(text) as T;
      } catch (parseError) {
        // Check if response was truncated
        const wasTruncated = finishReason === 'length';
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
 * Streaming OpenAI LLM call
 */
export async function streamLLMOpenAI(
  tracer: Tracer,
  options: LLMCallOptionsOpenAI
): Promise<ReadableStream<Uint8Array>> {
  const { model, messages, maxTokens, temperature = 0.7 } = options;

  const generation = tracer.generation(`openai-stream`, model, messages, {
    ...(maxTokens !== undefined && { max_tokens: maxTokens }),
    temperature,
    stream: true,
  });

  const startTime = Date.now();
  const state: StreamState = { text: "", inputTokens: 0, outputTokens: 0 };

  try {
    // Transform messages to OpenAI format
    const transformedMessages = messages.map((m) => {
      if (typeof m.content === "string") {
        return m;
      }
      const parts = (m.content as Array<TextContent | ImageContent>).map((item) => {
        if (item.type === "text") {
          return { type: "text", text: item.text };
        }
        if (item.type === "image" && item.source.type === "base64") {
          return {
            type: "image_url",
            image_url: {
              url: `data:${item.source.media_type};base64,${item.source.data}`,
            },
          };
        }
        return item;
      });
      return { ...m, content: parts };
    });

    const response = await fetchWithRetry("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}`,
      },
      body: JSON.stringify({
        model,
        ...(maxTokens !== undefined && { max_tokens: maxTokens }),
        temperature,
        messages: transformedMessages,
        stream: true,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[streamLLMOpenAI] OpenAI streaming API error (${response.status}):`, errorText);
      throw new Error(`OpenAI streaming API error (${response.status}): ${errorText}`);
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
              state.text += json.choices?.[0]?.delta?.content ?? "";
            } catch {
              // Skip non-JSON lines
            }
          }
          controller.enqueue(chunk);
        } catch (error) {
          console.error(`[streamLLMOpenAI] Error in transform:`, error);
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
          console.error(`[streamLLMOpenAI] Error in flush:`, error);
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
// OpenAI with Tools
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

export interface LLMWithToolsOptionsOpenAI {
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
 * Call OpenAI LLM with tools support
 * 
 * @example
 * ```ts
 * const result = await traceLLMWithToolsOpenAI(tracer, 'weather-agent', {
 *   model: 'gpt-4o',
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
export async function traceLLMWithToolsOpenAI(
  tracer: Tracer,
  name: string,
  options: LLMWithToolsOptionsOpenAI
): Promise<LLMWithToolsResult> {
  const { model, messages, tools, maxTokens, temperature = 0.7 } = options;

  const generation = tracer.generation(name, model, { messages, tools }, {
    ...(maxTokens !== undefined && { max_tokens: maxTokens }),
    temperature,
    provider: 'openai',
  });

  const startTime = Date.now();

  try {
    const response = await fetchWithRetry('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${Deno.env.get('OPENAI_API_KEY')}`,
      },
      body: JSON.stringify({
        model,
        messages,
        tools: tools.map(t => ({ type: 'function', function: t })),
        tool_choice: 'auto',
        ...(maxTokens !== undefined && { max_tokens: maxTokens }),
        temperature,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[traceLLMWithToolsOpenAI] OpenAI API error (${response.status}):`, errorText);
      throw new Error(`OpenAI API error (${response.status}): ${errorText}`);
    }

    const data = await response.json();
    const choice = data.choices[0];

    const result: LLMWithToolsResult = {
      message: choice.message,
      finishReason: choice.finish_reason,
      usage: {
        input: data.usage?.prompt_tokens ?? 0,
        output: data.usage?.completion_tokens ?? 0,
        total: data.usage?.total_tokens ?? 0,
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

// =============================================================================
// OpenAI Image Operations
// =============================================================================

type ImageSize = "1024x1024" | "1024x1536" | "1536x1024" | "1792x1024" | "1024x1792";
type ImageQuality = "low" | "medium" | "high";

export interface ImageEditOptionsOpenAI {
  imageData: Uint8Array;
  prompt: string;
  model?: string;
  size?: ImageSize;
  n?: number;
}

export interface ImageGenerateOptionsOpenAI {
  prompt: string;
  model?: string;
  size?: ImageSize;
  quality?: ImageQuality;
  n?: number;
}

/**
 * Edit an image using OpenAI image models
 */
export async function traceImageEditOpenAI(
  tracer: Tracer,
  options: ImageEditOptionsOpenAI
): Promise<{ base64: string }> {
  const { imageData, prompt, model = "gpt-image-1", size = "1024x1024", n = 1 } = options;

  const generation = tracer.generation("openai-image-edit", model, { prompt, size, n }, {
    image_input_size: imageData.length,
  });

  const startTime = Date.now();

  try {
    const formData = new FormData();
    formData.append("image", new Blob([new Uint8Array(imageData)], { type: "image/png" }), "input.png");
    formData.append("model", model);
    formData.append("prompt", prompt);
    formData.append("size", size);
    formData.append("n", String(n));

    const response = await fetchWithRetry("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}` },
      body: formData,
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[traceImageEditOpenAI] OpenAI API error (${response.status}):`, errorText);
      throw new Error(`OpenAI API error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    const enhancedBase64 = data.data?.[0]?.b64_json;

    if (!enhancedBase64) throw new Error("No base64 image data in response");

    const usage = data.usage ? {
      input: data.usage.input_tokens ?? 0,
      output: data.usage.output_tokens ?? 0,
      total: data.usage.total_tokens ?? 0,
    } : undefined;
    const costDetails = usage ? calculateImageCostDetails(model, usage) : undefined;

    generation.end({
      output: { success: true, images: n },
      usage,
      ...(costDetails && { costDetails }),
      metadata: { latencyMs: Date.now() - startTime, size, images: n },
    });

    return { base64: enhancedBase64 };
  } catch (error) {
    generation.end({
      output: { error: error.message },
      metadata: { latencyMs: Date.now() - startTime, status: "error" },
    });
    throw error;
  }
}

/**
 * Generate an image using OpenAI image models
 */
export async function traceImageGenerateOpenAI(
  tracer: Tracer,
  options: ImageGenerateOptionsOpenAI
): Promise<string[]> {
  const { prompt, model = "gpt-image-1", size = "1024x1024", quality = "medium", n = 1 } = options;

  const generation = tracer.generation("openai-image-generate", model, { prompt, size, quality, n }, {});

  const startTime = Date.now();

  try {
    const response = await fetchWithRetry("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}`,
      },
      body: JSON.stringify({ model, prompt, size, quality, n, response_format: "b64_json" }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[traceImageGenerateOpenAI] OpenAI API error (${response.status}):`, errorText);
      throw new Error(`OpenAI API error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    const images = data.data?.map((d: any) => d.b64_json) ?? [];

    const usage = data.usage ? {
      input: data.usage.input_tokens ?? 0,
      output: data.usage.output_tokens ?? 0,
      total: data.usage.total_tokens ?? 0,
    } : undefined;
    const costDetails = usage ? calculateImageCostDetails(model, usage) : undefined;

    generation.end({
      output: { success: true, images: images.length },
      usage,
      ...(costDetails && { costDetails }),
      metadata: { latencyMs: Date.now() - startTime, size, quality, images: images.length },
    });

    return images;
  } catch (error) {
    generation.end({
      output: { error: error.message },
      metadata: { latencyMs: Date.now() - startTime, status: "error" },
    });
    throw error;
  }
}
