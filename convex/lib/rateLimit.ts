import { MutationCtx, QueryCtx } from "../_generated/server";
import { Id } from "../_generated/dataModel";

/**
 * Database-based rate limiting for serverless environments.
 * Tracks request counts per user/operation in a rolling time window.
 */

export interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

// Default rate limits for different operations
export const RATE_LIMITS = {
  storyGeneration: {
    maxRequests: 5,
    windowMs: 60 * 60 * 1000, // 5 per hour
  },
  imageGeneration: {
    maxRequests: 20,
    windowMs: 60 * 60 * 1000, // 20 per hour
  },
  coverGeneration: {
    maxRequests: 10,
    windowMs: 60 * 60 * 1000, // 10 per hour
  },
  orderCreation: {
    maxRequests: 10,
    windowMs: 60 * 60 * 1000, // 10 per hour
  },
} as const;

type GenerationJobType = "story" | "images" | "cover" | "single_image";

interface GenerationJob {
  _id: Id<"generationJobs">;
  bookId: Id<"books">;
  type: GenerationJobType;
  status: "pending" | "in_progress" | "completed" | "failed";
  createdAt: number;
}

interface Book {
  _id: Id<"books">;
  userId: Id<"users">;
}

/**
 * Check if an operation is rate limited for a specific user.
 * Properly queries user's books first, then their generation jobs.
 */
export async function checkRateLimit(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
  operation: keyof typeof RATE_LIMITS
): Promise<{ allowed: boolean; retryAfter?: number }> {
  const config = RATE_LIMITS[operation];
  const windowStart = Date.now() - config.windowMs;

  // For order creation, check the orders table directly
  if (operation === "orderCreation") {
    const recentOrders = await ctx.db
      .query("orders")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.gte(q.field("createdAt"), windowStart))
      .collect();

    if (recentOrders.length >= config.maxRequests) {
      const oldestOrder = recentOrders.sort((a, b) => a.createdAt - b.createdAt)[0];
      const retryAfter = oldestOrder
        ? oldestOrder.createdAt + config.windowMs - Date.now()
        : config.windowMs;

      return {
        allowed: false,
        retryAfter: Math.max(0, retryAfter),
      };
    }

    return { allowed: true };
  }

  // For generation operations, we need to:
  // 1. Get all books owned by the user
  // 2. Get generation jobs for those books
  // 3. Filter by time window and operation type

  const userBooks = await ctx.db
    .query("books")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();

  if (userBooks.length === 0) {
    return { allowed: true };
  }

  const bookIds = new Set(userBooks.map((b: Book) => b._id));

  // Map operation to job types
  const typeMap: Record<string, GenerationJobType[]> = {
    storyGeneration: ["story"],
    imageGeneration: ["images", "single_image"],
    coverGeneration: ["cover"],
  };

  const relevantTypes = typeMap[operation] || [];

  // Query generation jobs for each book and filter
  const allJobs: GenerationJob[] = [];
  for (const book of userBooks) {
    const jobs = await ctx.db
      .query("generationJobs")
      .withIndex("by_book", (q) => q.eq("bookId", book._id))
      .filter((q) => q.gte(q.field("createdAt"), windowStart))
      .collect();
    allJobs.push(...jobs);
  }

  // Filter by relevant operation types
  const relevantJobs = allJobs.filter((job) =>
    relevantTypes.includes(job.type)
  );

  if (relevantJobs.length >= config.maxRequests) {
    // Find the oldest job in the window to calculate retry time
    const oldestJob = relevantJobs.sort((a, b) => a.createdAt - b.createdAt)[0];

    const retryAfter = oldestJob
      ? oldestJob.createdAt + config.windowMs - Date.now()
      : config.windowMs;

    return {
      allowed: false,
      retryAfter: Math.max(0, retryAfter),
    };
  }

  return { allowed: true };
}

/**
 * Simple per-minute rate limiting using a counter approach.
 * Suitable for quick checks without database overhead.
 */
export function calculateRateLimitKey(userId: string, operation: string): string {
  const minute = Math.floor(Date.now() / 60000);
  return `${userId}:${operation}:${minute}`;
}

/**
 * Format retry time for user-friendly message.
 */
export function formatRetryTime(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  if (seconds < 60) {
    return `${seconds} seconds`;
  }
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) {
    return `${minutes} minutes`;
  }
  const hours = Math.ceil(minutes / 60);
  return `${hours} hours`;
}

/**
 * Create a rate limit error with retry information.
 */
export function rateLimitError(retryAfter: number): Error {
  const formattedTime = formatRetryTime(retryAfter);
  return new Error(
    `Rate limit exceeded. Please try again in ${formattedTime}.`
  );
}
