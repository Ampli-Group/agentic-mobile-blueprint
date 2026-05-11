// Gemini-specific Langfuse tracing utilities

import type { Tracer, Usage, Message, JSONSchema } from "./shared.ts";
import { fetchWithRetry } from "./shared.ts";

// Re-export shared types and classes for convenience
export { Tracer, withTrace } from "./shared.ts";
export type { Usage, Message, JSONSchema, TraceOptions, TextContent, ImageContent, MessageContent } from "./shared.ts";

// =============================================================================
// Gemini Image Model Pricing (per 1M tokens, USD)
// =============================================================================

const GEMINI_IMAGE_MODEL_PRICING: Record<string, { input: number; output: number }> = {
  "gemini-3-pro-image-preview":  { input: 2.00,  output: 120.00 },
  "gemini-3.1-flash-image-preview": { input: 0.50,  output: 60.00 },  
  "gemini-2.0-flash":            { input: 0.10,  output: 0.40 },   
  "gemini-2.5-flash-image":      { input: 0.30,  output: 39.00 }, 
};

function calculateImageCostDetails(model: string, usage: { input: number; output: number }): { input: number; output: number; total: number } | undefined {
  const pricing = GEMINI_IMAGE_MODEL_PRICING[model];
  if (!pricing) return undefined;
  const inputCost = (usage.input / 1_000_000) * pricing.input;
  const outputCost = (usage.output / 1_000_000) * pricing.output;
  return { input: inputCost, output: outputCost, total: inputCost + outputCost };
}

// =============================================================================
// Gemini Schema Conversion
// =============================================================================

/**
 * Convert JSON Schema to Gemini-compatible format
 * 
 * Gemini's structured output API has compatibility quirks with standard JSON Schema:
 * - `additionalProperties` is not supported (causes API error)
 * - Nullable types must use `{ type: "string", nullable: true }` not `{ type: ["string", "null"] }`
 * 
 * @see https://ai.google.dev/gemini-api/docs/structured-output
 */
function convertSchemaForGemini(schema: JSONSchema | Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  
  for (const [key, value] of Object.entries(schema)) {
    // Skip additionalProperties - not supported by Gemini
    if (key === "additionalProperties") continue;
    
    // Convert nullable type arrays to Gemini format
    // { type: ["string", "null"] } -> { type: "string", nullable: true }
    if (key === "type" && Array.isArray(value)) {
      const types = value.filter((t: string) => t !== "null");
      const isNullable = value.includes("null");
      
      if (types.length === 1) {
        result["type"] = types[0];
        if (isNullable) {
          result["nullable"] = true;
        }
      } else {
        // Multiple non-null types - keep as is (shouldn't happen in our schemas)
        result[key] = types;
      }
      continue;
    }
    
    // Recursively process nested objects (like properties or items)
    if (value && typeof value === "object" && !Array.isArray(value)) {
      result[key] = convertSchemaForGemini(value as Record<string, unknown>);
    } else if (Array.isArray(value)) {
      // Handle arrays (like required) - don't modify
      result[key] = value;
    } else {
      result[key] = value;
    }
  }
  
  return result;
}

// =============================================================================
// Gemini LLM Call Options
// =============================================================================

export interface LLMCallOptionsGemini {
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
// Gemini Text Completion
// =============================================================================

/**
 * Unified Gemini LLM call with optional structured output support
 * 
 * @example Basic text completion
 * ```ts
 * const { text } = await traceLLMGemini(tracer, {
 *   model: "gemini-2.5-flash",
 *   messages: [{ role: "user", content: "Hello" }],
 * });
 * ```
 * 
 * @example Structured output with native JSON schema
 * ```ts
 * const { data } = await traceLLMGemini(tracer, {
 *   model: "gemini-2.5-flash",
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
export async function traceLLMGemini<T = unknown>(
  tracer: Tracer,
  options: LLMCallOptionsGemini
): Promise<{ text: string; usage: Usage; data?: T }> {
  const { model, messages, maxTokens, temperature = 0.7, schema } = options;
  const isStructured = !!schema;

  const generation = tracer.generation(
    `gemini-${isStructured ? "structured" : "completion"}`,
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
    // Build Gemini request
    const contents = messages.map((m) => {
      let parts: any[];
      if (typeof m.content === "string") {
        parts = [{ text: m.content }];
      } else if (Array.isArray(m.content)) {
        parts = m.content.map((item) => {
          if (item.type === "text") return { text: item.text };
          if (item.type === "image") {
            return { inlineData: { mimeType: item.source.media_type, data: item.source.data } };
          }
          return { text: "" };
        });
      } else {
        parts = [{ text: String(m.content) }];
      }
      return { role: m.role === "assistant" ? "model" : "user", parts };
    });
    
    // Build generation config with optional structured output
    const generationConfig: Record<string, unknown> = { temperature };
    if (maxTokens !== undefined) {
      generationConfig.maxOutputTokens = maxTokens;
    }
    if (schema) {
      // Native structured outputs via responseMimeType + responseSchema
      generationConfig.responseMimeType = "application/json";
      generationConfig.responseSchema = convertSchemaForGemini(schema);
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${Deno.env.get("GEMINI_API_KEY") ?? ""}`;
    
    const response = await fetchWithRetry(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents, generationConfig }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gemini API error (${response.status}): ${errorText}`);
    }

    const responseData = await response.json();
    const text = responseData.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const usage = {
      input: responseData.usageMetadata?.promptTokenCount ?? 0,
      output: responseData.usageMetadata?.candidatesTokenCount ?? 0,
      total: responseData.usageMetadata?.totalTokenCount ?? 0,
    };
    const finishReason = responseData.candidates?.[0]?.finishReason;
    
    // Validate that we got a response
    if (!text) {
      throw new Error('Empty response from Gemini API. Check API key and model name.');
    }

    // Parse structured output if schema was provided
    let data: T | undefined;
    if (isStructured && text) {
      try {
        data = JSON.parse(text) as T;
      } catch (parseError) {
        // Check if response was truncated
        const wasTruncated = finishReason === 'MAX_TOKENS';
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
 * Streaming Gemini LLM call
 */
export async function streamLLMGemini(
  tracer: Tracer,
  options: LLMCallOptionsGemini
): Promise<ReadableStream<Uint8Array>> {
  const { model, messages, maxTokens, temperature = 0.7 } = options;

  const generation = tracer.generation(`gemini-stream`, model, messages, {
    ...(maxTokens !== undefined && { max_tokens: maxTokens }),
    temperature,
    stream: true,
  });

  const startTime = Date.now();
  const state: StreamState = { text: "", inputTokens: 0, outputTokens: 0 };

  try {
    // Build Gemini request
    const contents = messages.map((m) => {
      let parts: any[];
      if (typeof m.content === "string") {
        parts = [{ text: m.content }];
      } else if (Array.isArray(m.content)) {
        parts = m.content.map((item) => {
          if (item.type === "text") return { text: item.text };
          if (item.type === "image") {
            return { inlineData: { mimeType: item.source.media_type, data: item.source.data } };
          }
          return { text: "" };
        });
      } else {
        parts = [{ text: String(m.content) }];
      }
      return { role: m.role === "assistant" ? "model" : "user", parts };
    });
    
    const generationConfig: Record<string, unknown> = { temperature };
    if (maxTokens !== undefined) {
      generationConfig.maxOutputTokens = maxTokens;
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?key=${Deno.env.get("GEMINI_API_KEY") ?? ""}&alt=sse`;
    
    const response = await fetchWithRetry(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents, generationConfig }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gemini streaming API error (${response.status}): ${errorText}`);
    }

    if (!response.body) throw new Error("No response body");

    const transformStream = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        const text = new TextDecoder().decode(chunk);
        const lines = text.split("\n").filter((l) => l.startsWith("data: "));
        for (const line of lines) {
          const data = line.slice(6);
          if (data === "[DONE]") continue;
          try {
            const json = JSON.parse(data);
            state.text += json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
            if (json.usageMetadata) {
              state.inputTokens = json.usageMetadata.promptTokenCount ?? state.inputTokens;
              state.outputTokens = json.usageMetadata.candidatesTokenCount ?? state.outputTokens;
            }
          } catch {
            // Skip non-JSON lines
          }
        }
        controller.enqueue(chunk);
      },
      flush() {
        const outputTokens = state.outputTokens || Math.ceil(state.text.length / 4);
        generation.end({
          output: state.text,
          usage: { input: state.inputTokens, output: outputTokens, total: state.inputTokens + outputTokens },
          metadata: { latencyMs: Date.now() - startTime, streamed: true },
        });
        tracer.flush();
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
// Gemini with Tools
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

export interface LLMWithToolsOptionsGemini {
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
 * Call Gemini LLM with tools support
 * 
 * @example
 * ```ts
 * const result = await traceLLMWithToolsGemini(tracer, 'weather-agent', {
 *   model: 'gemini-2.5-flash',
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
export async function traceLLMWithToolsGemini(
  tracer: Tracer,
  name: string,
  options: LLMWithToolsOptionsGemini
): Promise<LLMWithToolsResult> {
  const { model, messages, tools, maxTokens, temperature = 0.7 } = options;

  const generation = tracer.generation(name, model, { messages, tools }, {
    ...(maxTokens !== undefined && { max_tokens: maxTokens }),
    temperature,
    provider: 'gemini',
  });

  const startTime = Date.now();

  try {
    // Convert messages to Gemini format, preserving multi-turn tool conversation order
    const contents: Array<{ role: string; parts: unknown[] }> = [];
    let pendingToolResponses: unknown[] = [];

    for (const m of messages) {
      // Collect tool responses to batch into a single "user" turn
      if (m.tool_call_id) {
        pendingToolResponses.push({
          functionResponse: {
            name: (m as unknown as { name?: string }).name || 'function',
            response: { result: m.content },
          },
        });
        continue;
      }

      // Flush any pending tool responses before the next message
      if (pendingToolResponses.length > 0) {
        contents.push({ role: 'user', parts: pendingToolResponses });
        pendingToolResponses = [];
      }

      if (m.role === 'assistant') {
        const parts: unknown[] = [];
        if (m.content) parts.push({ text: m.content });
        // Include functionCall parts so Gemini sees what was called
        const mToolCalls = (m as unknown as { tool_calls?: ToolCall[] }).tool_calls;
        if (mToolCalls) {
          for (const tc of mToolCalls) {
            parts.push({
              functionCall: {
                name: tc.function.name,
                args: JSON.parse(tc.function.arguments),
              },
            });
          }
        }
        if (parts.length > 0) {
          contents.push({ role: 'model', parts });
        }
      } else {
        const text = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
        contents.push({ role: 'user', parts: [{ text }] });
      }
    }

    // Flush trailing tool responses
    if (pendingToolResponses.length > 0) {
      contents.push({ role: 'user', parts: pendingToolResponses });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${Deno.env.get('GEMINI_API_KEY') ?? ''}`;
    
    const response = await fetchWithRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents,
        tools: [{
          functionDeclarations: tools.map(t => ({
            name: t.name,
            description: t.description,
            parameters: convertSchemaForGemini(t.parameters as unknown as JSONSchema),
          })),
        }],
        generationConfig: {
          ...(maxTokens !== undefined && { maxOutputTokens: maxTokens }),
          temperature,
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gemini API error (${response.status}): ${errorText}`);
    }

    const data = await response.json();
    
    // Parse Gemini response
    const candidate = data.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    
    // Extract text content
    const textParts = parts.filter((p: any) => p.text);
    const textContent = textParts.map((p: any) => p.text).join('') || null;

    // Extract function calls
    const functionCalls = parts.filter((p: any) => p.functionCall);
    const toolCalls: ToolCall[] = functionCalls.map((p: any, i: number) => ({
      id: `gemini-${Date.now()}-${i}`, // Gemini doesn't provide IDs
      function: {
        name: p.functionCall.name,
        arguments: JSON.stringify(p.functionCall.args || {}),
      },
    }));

    const result: LLMWithToolsResult = {
      message: {
        role: 'assistant',
        content: textContent,
        tool_calls: toolCalls.length > 0 ? toolCalls : undefined,
      },
      finishReason: candidate?.finishReason || 'stop',
      usage: {
        input: data.usageMetadata?.promptTokenCount ?? 0,
        output: data.usageMetadata?.candidatesTokenCount ?? 0,
        total: data.usageMetadata?.totalTokenCount ?? 0,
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
// Gemini Image Operations
// =============================================================================

type ImageSize = "1K" | "2K" | "4K";
type AspectRatio = "1:1" | "3:4" | "4:3" | "9:16" | "16:9";

export interface ImageEditOptionsGemini {
  imageData: Uint8Array;
  prompt: string;
  model?: string;
  mimeType?: string;
  size?: ImageSize;
  aspectRatio?: AspectRatio;
}

export interface ImageGenerateOptionsGemini {
  prompt: string;
  model?: string;
  aspectRatio?: AspectRatio;
  size?: ImageSize;
}

/**
 * Edit an image using Gemini image models
 */
export async function traceImageEditGemini(
  tracer: Tracer,
  options: ImageEditOptionsGemini
): Promise<{ base64: string; usage: Usage }> {
  const {
    imageData,
    mimeType = "image/jpeg",
    prompt,
    model = "gemini-3-pro-image-preview",
    aspectRatio = "1:1",
    size = "1K",
  } = options;

  const generation = tracer.generation("gemini-image-edit", model, { prompt, aspectRatio, size }, {
    image_input_size: imageData.length,
  });

  const startTime = Date.now();

  try {
    let binary = "";
    for (let i = 0; i < imageData.length; i++) {
      binary += String.fromCharCode(imageData[i]);
    }
    const base64Image = btoa(binary);

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) throw new Error("GEMINI_API_KEY not set");

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const generationConfig: any = {
      responseModalities: ["Image"],
      imageConfig: { aspectRatio, imageSize: size },
    };

    const response = await fetchWithRetry(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ inlineData: { mimeType, data: base64Image } }, { text: prompt }] }],
        generationConfig,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gemini Image API error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    let enhancedBase64: string | null = null;
    for (const part of parts) {
      if (part.inlineData?.data) {
        enhancedBase64 = part.inlineData.data;
        break;
      }
    }

    if (!enhancedBase64) throw new Error("No image data in Gemini response");

    const usageMetadata = data.usageMetadata || {};
    const usage = {
      input: usageMetadata.promptTokenCount || 0,
      output: usageMetadata.candidatesTokenCount || 0,
      total: usageMetadata.totalTokenCount || 0,
    };
    const costDetails = calculateImageCostDetails(model, usage);

    generation.end({
      output: { success: true, output_size: enhancedBase64.length },
      usage,
      ...(costDetails && { costDetails }),
      metadata: { latencyMs: Date.now() - startTime, model, aspectRatio, size },
    });

    return { base64: enhancedBase64, usage };
  } catch (error) {
    generation.end({
      output: { error: error.message },
      metadata: { latencyMs: Date.now() - startTime, status: "error" },
    });
    throw error;
  }
}

/**
 * Generate an image using Gemini image models
 */
export async function traceImageGenerateGemini(
  tracer: Tracer,
  options: ImageGenerateOptionsGemini
): Promise<string[]> {
  const {
    prompt,
    model = "gemini-3-pro-image-preview",
    aspectRatio = "1:1",
    size = "1K",
  } = options;

  const generation = tracer.generation("gemini-image-generate", model, { prompt, aspectRatio, size }, {});

  const startTime = Date.now();

  try {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) throw new Error("GEMINI_API_KEY not set");

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const generationConfig: any = {
      responseModalities: ["Image"],
      imageConfig: { aspectRatio, imageSize: size },
    };

    const response = await fetchWithRetry(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gemini Image API error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const images: string[] = [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        images.push(part.inlineData.data);
      }
    }

    if (images.length === 0) throw new Error("No image data in Gemini response");

    const usageMetadata = data.usageMetadata || {};
    const usage = {
      input: usageMetadata.promptTokenCount || 0,
      output: usageMetadata.candidatesTokenCount || 0,
      total: usageMetadata.totalTokenCount || 0,
    };
    const costDetails = calculateImageCostDetails(model, usage);

    generation.end({
      output: { success: true, images: images.length },
      usage,
      ...(costDetails && { costDetails }),
      metadata: { latencyMs: Date.now() - startTime, model, aspectRatio, size },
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
