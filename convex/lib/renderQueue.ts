import { isTextPage } from "./bookLayout";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { getRenderAccess, renderTier } from "./renderAccess";

export async function reserveRender(
  ctx: MutationCtx,
  book: Doc<"books">,
  type: "story" | "single_image" | "cover",
  pageId?: Id<"pages">,
): Promise<Id<"generationJobs">> {
  if (!process.env.OPENAI_API_KEY?.trim()) throw new Error("Illustrations are not configured yet.");
  const { size, job, remaining } = await getRenderAccess(ctx, book);
  if (!size) throw new Error("Complete checkout first.");
  if (job && (job.status === "pending" || job.status === "in_progress")) {
    if (job.type === "story" && type === "story" && renderTier(job.size) === size) return job._id;
    throw new Error("Another illustration is in progress.");
  }
  if (type === "story") {
    if (book.awaitingApproval) throw new Error("Please approve your story before illustrating it.");
    if (renderTier(book.coverSize) === size && book.coverImageId)
      throw new Error("This book has already been illustrated.");
  } else {
    if (renderTier(book.coverSize) !== size || !book.coverImageId)
      throw new Error("Finish generating the book first.");
    if (remaining < 1) throw new Error("No illustration revisions left.");
    if (pageId) {
      const page = await ctx.db.get(pageId);
      if (page?.bookId !== book._id) throw new Error("Page not found.");
      if (isTextPage(page, book.pictureAndText)) throw new Error("Select an illustrated page.");
    }
  }

  const jobId = await ctx.db.insert("generationJobs", {
    bookId: book._id,
    type,
    size,
    pageId,
    status: "pending",
    progress: 0,
    createdAt: Date.now(),
  });
  if (type === "story") {
    await ctx.db.patch(book._id, { status: "generating", updatedAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.books.actions.renderNext, { jobId });
  }
  // A crashed worker must not permanently reserve a revision or block a retry.
  await ctx.scheduler.runAfter(
    type === "story" ? 150 * 60_000 : 10 * 60_000,
    internal.books.internalMutations.failRender,
    { jobId, error: "Rendering timed out. Please retry." },
  );
  return jobId;
}
