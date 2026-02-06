/**
 * Standardized error handling utilities for Convex functions.
 *
 * Error Handling Patterns:
 * 1. AuthenticationError - User not authenticated
 * 2. AuthorizationError - User doesn't have permission
 * 3. NotFoundError - Resource not found
 * 4. ValidationError - Invalid input
 * 5. ExternalServiceError - Third-party API failures (Stripe, Lulu, AI)
 * 6. ConfigurationError - Missing environment variables
 */

/**
 * Base error class for StoryBloom errors
 */
export class StoryBloomError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number = 500
  ) {
    super(message);
    this.name = "StoryBloomError";
  }
}

/**
 * Authentication required error
 */
export class AuthenticationError extends StoryBloomError {
  constructor(message = "Authentication required") {
    super(message, "AUTHENTICATION_REQUIRED", 401);
    this.name = "AuthenticationError";
  }
}

/**
 * Authorization/permission error
 */
export class AuthorizationError extends StoryBloomError {
  constructor(resource: string) {
    super(`You don't have permission to access this ${resource}`, "FORBIDDEN", 403);
    this.name = "AuthorizationError";
  }
}

/**
 * Resource not found error
 */
export class NotFoundError extends StoryBloomError {
  constructor(resource: string) {
    super(`${resource} not found`, "NOT_FOUND", 404);
    this.name = "NotFoundError";
  }
}

/**
 * Validation error for invalid input
 */
export class ValidationError extends StoryBloomError {
  constructor(message: string) {
    super(message, "VALIDATION_ERROR", 400);
    this.name = "ValidationError";
  }
}

/**
 * External service error (Stripe, Lulu, AI APIs)
 */
export class ExternalServiceError extends StoryBloomError {
  constructor(service: string, originalError?: Error) {
    const message = originalError
      ? `${service} service error: ${originalError.message}`
      : `${service} service error`;
    super(message, "EXTERNAL_SERVICE_ERROR", 502);
    this.name = "ExternalServiceError";
  }
}

/**
 * Configuration error (missing env vars)
 */
export class ConfigurationError extends StoryBloomError {
  constructor(configName: string) {
    // Don't expose the actual config name to clients
    super("Service configuration error. Please contact support.", "CONFIGURATION_ERROR", 500);
    this.name = "ConfigurationError";
    // Log the actual issue server-side
    console.error(`Configuration error: ${configName} is not configured`);
  }
}

/**
 * Rate limit exceeded error
 */
export class RateLimitError extends StoryBloomError {
  constructor(retryAfterMs: number) {
    const seconds = Math.ceil(retryAfterMs / 1000);
    const message = seconds < 60
      ? `Rate limit exceeded. Please try again in ${seconds} seconds.`
      : `Rate limit exceeded. Please try again in ${Math.ceil(seconds / 60)} minutes.`;
    super(message, "RATE_LIMIT_EXCEEDED", 429);
    this.name = "RateLimitError";
  }
}

/**
 * Log error with context for debugging
 */
export function logError(
  context: string,
  error: unknown,
  additionalInfo?: Record<string, unknown>
): void {
  const errorMessage = error instanceof Error ? error.message : String(error);
  const errorStack = error instanceof Error ? error.stack : undefined;

  console.error(`[${context}] Error:`, {
    message: errorMessage,
    stack: errorStack,
    ...additionalInfo,
  });
}

/**
 * Safely extract error message from unknown error
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

/**
 * Wrap async operations that can partially fail
 * Returns { success: true, result } or { success: false, error }
 */
export async function safeAsync<T>(
  operation: () => Promise<T>,
  context: string
): Promise<{ success: true; result: T } | { success: false; error: string }> {
  try {
    const result = await operation();
    return { success: true, result };
  } catch (error) {
    logError(context, error);
    return { success: false, error: getErrorMessage(error) };
  }
}
