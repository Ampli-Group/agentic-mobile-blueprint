# Langfuse Tracing Modules

Provider-specific Langfuse tracing utilities for AI operations.

## Structure

```
langfuse/
├── shared.ts      # Base types, Tracer class, withTrace()
├── gemini.ts      # Gemini-specific tracing
├── anthropic.ts   # Anthropic-specific tracing
└── openai.ts      # OpenAI-specific tracing
```

## Usage

```typescript
import { withTrace, traceLLMGemini } from '../_shared/langfuse/gemini.ts';
import type { Tracer } from '../_shared/langfuse/shared.ts';
```

## Available Functions

### shared.ts
- `withTrace()` - Wrap operations with tracing
- `Tracer` class - Core tracing functionality
- Types: `Usage`, `Message`, `JSONSchema`, etc.

### gemini.ts
- `traceLLMGemini()` - Gemini text/structured output
- `streamLLMGemini()` - Streaming responses
- `traceLLMWithToolsGemini()` - Function calling
- `traceImageEditGemini()` - Image editing
- `traceImageGenerateGemini()` - Image generation

### anthropic.ts
- `traceLLMAnthropic()` - Claude text/structured output
- `streamLLMAnthropic()` - Streaming responses
- `traceLLMWithToolsAnthropic()` - Function calling

### openai.ts
- `traceLLMOpenAI()` - OpenAI text/structured output
- `streamLLMOpenAI()` - Streaming responses
- `traceLLMWithToolsOpenAI()` - Function calling
- `traceImageEditOpenAI()` - Image editing
- `traceImageGenerateOpenAI()` - Image generation
