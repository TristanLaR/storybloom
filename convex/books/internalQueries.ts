import { getRenderAccess, renderTier } from "../lib/renderAccess";
import { internalQuery } from "../_generated/server";
import { v } from "convex/values";

export const getBookInternal = internalQuery({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.bookId);
  },
});

export const renderContext = internalQuery({
  args: { jobId: v.id("generationJobs") },
  handler: async (ctx, { jobId }) => {
    const job = await ctx.db.get(jobId);
    if (!job || job.status === "failed" || job.status === "completed" || !job.size) return null;
    const book = await ctx.db.get(job.bookId);
    if (!book) throw new Error("Book not found.");
    if (book.awaitingApproval) return null;
    const access = await getRenderAccess(ctx, book);
    if (!access.size || renderTier(job.size) !== access.size || access.job?._id !== jobId)
      throw new Error("Render access changed.");
    const pages = await ctx.db
      .query("pages")
      .withIndex("by_book_page", (q) => q.eq("bookId", book._id))
      .collect();
    const cast = await ctx.db
      .query("characters")
      .withIndex("by_book_order", (q) => q.eq("bookId", book._id))
      .collect();
    return { book, cast, pages, size: access.size };
  },
});
