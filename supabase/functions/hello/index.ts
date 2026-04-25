import { initSentry, Sentry, handleError } from "../_shared/sentry.ts";
import { withTrace, traceLLMGemini, type JSONSchema } from "../_shared/langfuse/gemini.ts";

// Initialize Sentry
initSentry();

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// JSON Schema for structured greeting output
const GreetingSchema: JSONSchema = {
  type: "object",
  properties: {
    greeting: { type: "string", description: "The greeting message" },
    tone: { type: "string", description: "Tone of the greeting (friendly, formal, playful, etc.)" },
    language: { type: "string", description: "Language code (en, pl, es, etc.)" },
    emoji: { type: ["string", "null"], description: "Optional emoji that fits the greeting" },
  },
  required: ["greeting", "tone", "language"],
  additionalProperties: false,
};

interface StructuredGreeting {
  greeting: string;
  tone: string;
  language: string;
  emoji?: string | null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const body = await req.json().catch(() => ({}));
  const name = body.name || "World";
  const useAI = body.useAI === true;
  const structured = body.structured === true;

  // Sample: Capture message in Sentry
  Sentry.captureMessage(`Hello function called with name: ${name}`, "info");

  try {
    return await withTrace(
      {
        name: "hello-function",
        input: { name, useAI, structured },
        metadata: { function: "hello" },
        tags: ["edge-function"],
      },
      async (tracer) => {
        let response: any;

        if (useAI && structured) {
          // Sample: Structured output with JSON schema
          const { data } = await traceLLMGemini<StructuredGreeting>(tracer, {
            model: "gemini-2.0-flash-lite",
            messages: [
              {
                role: "user",
                content: `Generate a creative greeting for someone named ${name}. 
            
Make it friendly and warm. Choose an appropriate tone and include an emoji if it fits.
The greeting should be in English.`,
              },
            ],
            schema: GreetingSchema,
            temperature: 0.9,
            maxTokens: 150,
          });

          if (!data) throw new Error("Structured output returned no data");

          response = {
            message: data.greeting,
            metadata: {
              tone: data.tone,
              language: data.language,
              emoji: data.emoji,
            },
          };
        } else if (useAI) {
          // Sample: Simple text completion with Langfuse tracing
          const { text } = await traceLLMGemini(tracer, {
            model: "gemini-2.0-flash-lite",
            messages: [
              {
                role: "user",
                content: `Generate a creative, friendly greeting for someone named ${name}. Keep it under 20 words.`,
              },
            ],
            temperature: 0.9,
            maxTokens: 100,
          });

          response = { message: text.trim() };
        } else {
          // Simple greeting without AI
          response = { message: `Hello ${name}!` };
        }

        return Response.json(response, { headers: corsHeaders });
      }
    );
  } catch (error) {
    return handleError(error, {
      functionName: 'hello',
      context: { method: req.method, url: req.url, name },
      corsHeaders,
    });
  }
});
