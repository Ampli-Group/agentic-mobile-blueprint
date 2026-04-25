import * as Sentry from "@sentry/deno";

export function initSentry() {
  const dsn = Deno.env.get("SENTRY_DSN");
  
  if (!dsn) {
    console.warn('⚠️ SENTRY_DSN not set - Sentry error tracking disabled');
    return;
  }

  Sentry.init({
    dsn,
    tracesSampleRate: 0.1,
    environment: Deno.env.get("ENVIRONMENT") || "production",
    beforeSend(event) {
      // Remove sensitive data from events
      if (event.request?.headers) {
        delete event.request.headers['Authorization'];
        delete event.request.headers['authorization'];
      }
      return event;
    },
  });

}

/**
 * Set user context for Sentry
 */
export function setSentryUser(userId: string, email?: string) {
  Sentry.setUser({
    id: userId,
    email,
  });
}

/**
 * Add breadcrumb for tracking function execution flow
 */
export function addBreadcrumb(message: string, data?: Record<string, unknown>) {
  Sentry.addBreadcrumb({
    message,
    data,
    timestamp: Date.now() / 1000,
  });
}

/**
 * Generic error handler that automatically captures to Sentry and returns formatted response
 * 
 * @example
 * ```ts
 * } catch (error) {
 *   return handleError(error, {
 *     functionName: 'analyze-item',
 *     context: { itemId: item_id },
 *     corsHeaders,
 *   });
 * }
 * ```
 */
export function handleError(
  error: unknown,
  options: {
    functionName: string;
    context?: Record<string, unknown>;
    corsHeaders?: Record<string, string>;
    statusCode?: number;
  }
): Response {
  const { functionName, context, corsHeaders = {}, statusCode = 500 } = options;

  // Log to console (full error for debugging)
  console.error(`[${functionName}] Error:`, error);

  // Capture to Sentry with full error details (only if initialized)
  const dsn = Deno.env.get("SENTRY_DSN");
  if (dsn) {
    Sentry.captureException(error, {
      tags: { function: functionName },
      extra: {
        ...context,
        // Include full error details in Sentry
        errorMessage: error instanceof Error ? error.message : String(error),
        errorStack: error instanceof Error ? error.stack : undefined,
      },
    });
  }

  // Return generic error message to client (don't expose internal details)
  return new Response(
    JSON.stringify({ 
      error: 'An error occurred while processing your request. Please try again.' 
    }),
    {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: statusCode,
    }
  );
}

/**
 * Wraps an async handler function with automatic error capture
 * 
 * @example
 * ```ts
 * Deno.serve(withErrorCapture('analyze-item', async (req: Request) => {
 *   // Your handler code here
 *   // Any thrown errors will automatically be captured to Sentry
 *   return new Response(JSON.stringify({ success: true }));
 * }));
 * ```
 */
export function withErrorCapture(
  functionName: string,
  handler: (req: Request) => Promise<Response>,
  corsHeaders?: Record<string, string>
): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    try {
      return await handler(req);
    } catch (error) {
      return handleError(error, {
        functionName,
        context: { method: req.method, url: req.url },
        corsHeaders,
      });
    }
  };
}

export { Sentry };
