import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { PRICING } from "./pricing";

// Older paid books and their consumed revisions were recorded as 4K.
export function renderTier(size: Doc<"generationJobs">["size"]) {
  return size === "4K" ? "high" : size;
}

// Only a signed, fully settled live payment for this book can unlock high resolution.
// Neither a book status nor a client-supplied string grants access.
export function renderAccess(book: Doc<"books">, payments: Doc<"payments">[], tester?: string) {
  const settled = payments.filter(
    (p) => p.userId === book.userId && p.bookId === book._id && p.status === "succeeded",
  );
  const purchases = settled.filter((p) => p.type === "generation" && p.amount === PRICING.generation);
  const paid = purchases.some((p) => p.live === true);
  const test = !paid && (tester === book.userId || purchases.some((p) => p.live === false));
  const size = paid ? ("high" as const) : test ? ("1K" as const) : null;
  const extra = settled.reduce((sum, p) => {
    if (p.type !== "regeneration" || p.live !== paid || p.amount <= 0 || p.amount % PRICING.regeneration)
      return sum;
    return sum + p.amount / PRICING.regeneration;
  }, 0);
  return { size, revisions: size ? PRICING.includedRevisions + extra : 0 };
}

// Mutations checking only the purchased tier do not need the job history.
export async function getRenderEntitlement(ctx: Pick<QueryCtx, "db">, book: Doc<"books">) {
  const payments = await ctx.db
    .query("payments")
    .withIndex("by_book", (q) => q.eq("bookId", book._id))
    .collect();
  return renderAccess(book, payments, process.env.STORYBLOOM_TESTER_ID);
}

export async function getRenderAccess(ctx: Pick<QueryCtx, "db">, book: Doc<"books">) {
  const { size, revisions } = await getRenderEntitlement(ctx, book);
  const jobs = await ctx.db
    .query("generationJobs")
    .withIndex("by_book", (q) => q.eq("bookId", book._id))
    .order("desc")
    .collect();
  const used = jobs.filter(
    (j) => renderTier(j.size) === size && j.type !== "story" && j.status !== "failed",
  ).length;
  return { size, remaining: Math.max(0, revisions - used), job: jobs[0] ?? null };
}
