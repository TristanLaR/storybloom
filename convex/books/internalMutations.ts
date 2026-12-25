import { storyDraft, artIssues } from "../lib/storyPreferences";
import { printProof } from "../lulu/proof";
import { BOOK_SPECS } from "../lib/config";
import { reserveRender } from "../lib/renderQueue";
import { getAuthenticatedUser, verifyBookOwnership } from "../lib/authHelpers";
import { internal } from "../_generated/api";
import { getRenderEntitlement, renderTier } from "../lib/renderAccess";
import { internalMutation } from "../_generated/server";
import { v } from "convex/values";

export const updateBookStatusInternal = internalMutation({
  args: {
    bookId: v.id("books"),
    status: v.union(
      v.literal("setup"),
      v.literal("generating"),
      v.literal("draft"),
      v.literal("finalized"),
      v.literal("ordered"),
    ),
  },
  handler: async (ctx, args) => {
    const updates: Record<string, unknown> = {
      status: args.status,
      updatedAt: Date.now(),
    };

    if (args.status === "finalized") {
      updates.finalizedAt = Date.now();
    }

    await ctx.db.patch(args.bookId, updates);
  },
});

export const updateBookCover = internalMutation({
  args: {
    bookId: v.id("books"),
    coverImageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.bookId, {
      coverImageId: args.coverImageId,
      updatedAt: Date.now(),
    });
  },
});

export const updateBookCoverPrompt = internalMutation({
  args: {
    bookId: v.id("books"),
    coverPrompt: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.bookId, {
      coverPrompt: args.coverPrompt,
      updatedAt: Date.now(),
    });
  },
});

export const incrementCoverRegenerationCount = internalMutation({
  args: {
    bookId: v.id("books"),
  },
  handler: async (ctx, args) => {
    const book = await ctx.db.get(args.bookId);
    if (!book) {
      throw new Error("Book not found");
    }

    await ctx.db.patch(args.bookId, {
      coverRegenerationCount: (book.coverRegenerationCount || 0) + 1,
      updatedAt: Date.now(),
    });
  },
});

export const updateBookTitle = internalMutation({
  args: {
    bookId: v.id("books"),
    title: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.bookId, {
      title: args.title,
      updatedAt: Date.now(),
    });
  },
});

export const updateBookAuthor = internalMutation({
  args: {
    bookId: v.id("books"),
    authorName: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.bookId, {
      authorName: args.authorName,
      updatedAt: Date.now(),
    });
  },
});

export const savePrintProof = internalMutation({
  args: {
    bookId: v.id("books"),
    interiorPdfId: v.id("_storage"),
    coverPdfId: v.id("_storage"),
    printProof,
  },
  handler: async (ctx, { bookId, ...files }) => {
    const book = await ctx.db.get(bookId);
    const revision = files.printProof;
    if (!book || book.updatedAt !== revision.bookUpdated) return false;
    const pages = await ctx.db
      .query("pages")
      .withIndex("by_book_page", (q) => q.eq("bookId", bookId))
      .collect();
    if (
      pages.length !== revision.pages.length ||
      pages.some((page, i) => page.updatedAt !== revision.pages[i])
    )
      return false;
    // Saving a proof should not change the book's last edit time.
    await ctx.db.patch(bookId, files);
    return true;
  },
});

export const startRender = internalMutation({
  args: {
    bookId: v.id("books"),
    type: v.union(v.literal("story"), v.literal("cover"), v.literal("single_image")),
    pageId: v.optional(v.id("pages")),
  },
  handler: async (ctx, { bookId, type, pageId }) => {
    const book = await verifyBookOwnership(ctx, bookId, await getAuthenticatedUser(ctx));
    return reserveRender(ctx, book, type, pageId);
  },
});

export const failRender = internalMutation({
  args: { jobId: v.id("generationJobs"), error: v.string() },
  handler: async (ctx, { jobId, error }) => {
    const job = await ctx.db.get(jobId);
    if (!job || job.status === "completed" || job.status === "failed") return;
    await ctx.db.patch(jobId, { status: "failed", error, completedAt: Date.now() });
    if (job.type === "story" && (await ctx.db.get(job.bookId))) {
      await ctx.db.patch(job.bookId, { status: "setup", updatedAt: Date.now() });
    }
  },
});

// The draft is private until editing succeeds. Keep it on the book across
// failed jobs so Resume can review the same manuscript with the same cover.
export const beginStoryReview = internalMutation({
  args: { jobId: v.id("generationJobs"), draft: storyDraft },
  handler: async (ctx, { jobId, draft }) => {
    const job = await ctx.db.get(jobId);
    if (!job || job.status !== "pending" || job.type !== "story")
      throw new Error("This story job is no longer active.");
    await ctx.db.patch(job.bookId, { pendingStory: draft });
    await ctx.db.patch(jobId, {
      currentStep: "Checking the story and picture ideas across all 11 scenes…",
    });
  },
});

export const saveStory = internalMutation({
  args: {
    output: v.optional(v.string()),
    input: v.optional(v.string()),
    jobId: v.id("generationJobs"),
    coverPrompt: v.string(),
    pages: v.array(
      v.object({
        pageNumber: v.number(),
        pageType: v.union(
          v.literal("story"),
          v.literal("title"),
          v.literal("back_cover"),
          v.literal("dedication"),
        ),
        textContent: v.string(),
        textPosition: v.union(v.literal("top"), v.literal("bottom"), v.literal("middle")),
        imagePrompt: v.string(),
        visualState: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, { jobId, coverPrompt, pages, input, output }) => {
    const job = await ctx.db.get(jobId);
    if (!job || job.status !== "pending" || pages.length !== BOOK_SPECS.totalPages)
      throw new Error("Cannot save story.");
    const now = Date.now();
    const book = await ctx.db.get(job.bookId);
    if (!book) throw new Error("Book unavailable.");
    for (const page of pages) {
      await ctx.db.insert("pages", {
        ...page,
        ...(page.pageType === "story" && page.pageNumber % 2 === 0
          ? {
              plannedText: [page.textContent, pages[page.pageNumber].textContent]
                .filter(Boolean)
                .join(" "),
            }
          : {}),
        bookId: job.bookId,
        imageGenerationCount: 0,
        createdAt: now,
        updatedAt: now,
      });
    }
    await ctx.db.patch(job.bookId, {
      coverPrompt,
      pendingStory: undefined,
      pairedSpreads: true,
      updatedAt: now,
    });
    // Planner purchases stop here until the owner approves the manuscript.
    await ctx.db.insert("creations", {
      userId: book.userId,
      bookId: book._id,
      title: book.title,
      kind: "story",
      images: [],
      input,
      text: pages
        .filter((p) => p.pageType === "story" && p.textContent)
        .map((p) => p.textContent)
        .join("\n\n"),
      output: output ?? JSON.stringify({ coverPrompt, pages }),
    });
    if (book.preferences) {
      await ctx.db.patch(job.bookId, {
        pictureAndText: true,
        awaitingApproval: true,
        status: "draft",
      });
      await ctx.db.patch(jobId, {
        status: "completed",
        progress: 100,
        currentStep: "Story ready to review",
        completedAt: now,
      });
      return;
    }
    await ctx.db.patch(jobId, {
      status: "in_progress",
      progress: 4,
      currentStep: "Illustrating spread 1",
    });
    await ctx.scheduler.runAfter(0, internal.books.actions.renderNext, { jobId });
  },
});

export const saveArtwork = internalMutation({
  args: {
    input: v.optional(v.string()),
    jobId: v.id("generationJobs"),
    pageId: v.optional(v.id("pages")),
    images: v.array(v.id("_storage")),
    operation: v.union(
      v.literal("illustrate"),
      v.literal("add"),
      v.literal("separate"),
      v.literal("edit"),
      v.literal("editLayer"),
    ),
    layerId: v.optional(v.id("_storage")),
    label: v.optional(v.string()),
  },
  handler: async (ctx, { jobId, pageId, images, operation, layerId, label, input }) => {
    const job = await ctx.db.get(jobId);
    if (!job?.size || job.status === "completed" || job.status === "failed")
      throw new Error("Job stopped.");
    const book = await ctx.db.get(job.bookId);
    const size = renderTier(job.size);
    if (!book || (await getRenderEntitlement(ctx, book)).size !== size)
      throw new Error("Render access changed.");
    const now = Date.now();
    const revision = job.type !== "story";
    const paired = !revision && book.pairedSpreads;
    const panorama = paired && !book.pictureAndText;
    const expected = operation === "separate" || (panorama && pageId) ? 2 : 1;
    if (images.length !== expected) throw new Error("Missing artwork.");
    if (pageId || images[0] !== book.previewCoverId) {
      await ctx.db.insert("creations", {
        userId: book.userId,
        bookId: book._id,
        kind: pageId ? "illustration" : "cover",
        title: book.title,
        images,
        input: input ?? label,
      });
    }
    const pages = panorama
      ? await ctx.db
          .query("pages")
          .withIndex("by_book_page", (q) => q.eq("bookId", book._id))
          .collect()
      : [];
    if (pageId) {
      const page = await ctx.db.get(pageId);
      if (!page || page.bookId !== job.bookId) throw new Error("Page not found.");
      const layers = page.layers ?? [];
      const subject = label?.trim().slice(0, 60) || "Subject";
      if (operation === "editLayer" && !layers.some((l) => l.imageId === layerId))
        throw new Error("Missing layer.");
      const newLayers =
        operation === "editLayer"
          ? layers.map((l) => (l.imageId === layerId ? { ...l, imageId: images[0] } : l))
          : operation === "add"
            ? [...layers, { imageId: images[0], x: 0, y: 0, scale: 0.35, label: subject }]
            : operation === "separate"
              ? [{ imageId: images[1], x: 0, y: 0, scale: 1, label: subject }, ...layers]
              : layers;
      await ctx.db.patch(pageId, {
        imageId: operation === "add" || operation === "editLayer" ? page.imageId : images[0],
        imageSize: size,
        layers: newLayers,
        updatedAt: now,
        imageGenerationCount: page.imageGenerationCount + Number(revision),
      });
      if (panorama) {
        const right = pages[page.pageNumber];
        if (
          page.pageNumber % 2 ||
          page.pageType !== "story" ||
          right?.pageType !== "story" ||
          right.pageNumber !== page.pageNumber + 1
        )
          throw new Error("Invalid page pair.");
        await ctx.db.patch(right._id, { imageId: images[1], imageSize: size, updatedAt: now });
      }
      await ctx.db.patch(job.bookId, { interiorPdfId: undefined, updatedAt: now });
      if (!revision) {
        const number = paired ? page.pageNumber / 2 : page.pageNumber;
        const total = paired ? BOOK_SPECS.storySpreads : BOOK_SPECS.totalPages;
        await ctx.db.patch(jobId, {
          status: "in_progress",
          progress: Math.round(((number + 1) / (total + 2)) * 100),
          currentStep:
            number === total
              ? book.previewCoverId
                ? "Finishing your book"
                : "Painting the cover"
              : `Illustrating ${paired ? "spread" : "page"} ${number + 1} of ${total}`,
        });
        await ctx.scheduler.runAfter(0, internal.books.actions.renderNext, { jobId });
        return;
      }
    } else {
      if (!revision && book.previewCoverId && images[0] !== book.previewCoverId)
        throw new Error("The saved cover must be used.");
      if (panorama) {
        // Reuse interior art as bookends. These page records can still be edited independently.
        const title = pages[0];
        const back = pages.at(-1);
        const opening = pages[1];
        const closing = pages.at(-2);
        if (
          title?.pageType !== "title" ||
          back?.pageType !== "back_cover" ||
          !opening?.imageId ||
          !closing?.imageId
        )
          throw new Error("Missing endpaper artwork.");
        await ctx.db.patch(title._id, {
          imageId: opening.imageId,
          imageSize: size,
          updatedAt: now,
        });
        await ctx.db.patch(back._id, { imageId: closing.imageId, imageSize: size, updatedAt: now });
      }
      await ctx.db.patch(job.bookId, {
        coverImageId: images[0],
        coverPdfId: undefined,
        coverSize: size,
        updatedAt: now,
        coverRegenerationCount: (book.coverRegenerationCount ?? 0) + Number(revision),
        ...(!revision ? { status: "draft" as const } : {}),
      });
    }
    await ctx.db.patch(jobId, { status: "completed", progress: 100, completedAt: now });
    if (revision) {
      // An earlier report describes the previous artwork and remains in history.
      await ctx.db.patch(job.bookId, { artReview: undefined });
    } else {
      await ctx.db.patch(job.bookId, { artReview: { jobId, status: "queued", issues: [] } });
      await ctx.scheduler.runAfter(0, internal.books.actions.reviewArtwork, { jobId });
      // Abandoned actions must not leave an endless progress message.
      await ctx.scheduler.runAfter(5 * 60_000, internal.books.internalMutations.finishArtReview, {
        jobId,
      });
    }
  },
});

// Claim once after the completed book is safely stored. This never reserves
// a revision or retries a billable call when another worker already started.
export const claimArtReview = internalMutation({
  args: { jobId: v.id("generationJobs") },
  handler: async (ctx, { jobId }) => {
    const job = await ctx.db.get(jobId);
    if (job?.type !== "story" || job.status !== "completed" || !job.size) return null;
    const book = await ctx.db.get(job.bookId);
    if (
      book?.artReview?.jobId !== jobId ||
      book.artReview.status !== "queued" ||
      !book.coverImageId ||
      (await getRenderEntitlement(ctx, book)).size !== renderTier(job.size)
    )
      return null;
    const pages = await ctx.db
      .query("pages")
      .withIndex("by_book_page", (q) => q.eq("bookId", job.bookId))
      .collect();
    const cast = (
      await ctx.db
        .query("characters")
        .withIndex("by_book_order", (q) => q.eq("bookId", job.bookId))
        .collect()
    ).map(({ name, illustrationNotes }) => ({ name, illustrationNotes }));
    await ctx.db.patch(book._id, { artReview: { jobId, status: "checking", issues: [] } });
    const { title, artStyle, coverImageId, pictureAndText } = book;
    return { book: { title, artStyle, coverImageId, pictureAndText, cast }, pages };
  },
});

export const finishArtReview = internalMutation({
  args: {
    jobId: v.id("generationJobs"),
    report: v.optional(v.object({ input: v.string(), output: v.string(), issues: artIssues })),
  },
  handler: async (ctx, { jobId, report }) => {
    const job = await ctx.db.get(jobId);
    if (job?.type !== "story" || job.status !== "completed") return;
    const book = await ctx.db.get(job.bookId);
    if (!book) return;
    const current = book.artReview;
    const active =
      current?.jobId === jobId && (current.status === "checking" || current.status === "queued");
    if (report && (current?.jobId !== jobId || current.status === "checking")) {
      const text = report.issues.length
        ? report.issues
            .map(
              ({ sceneNumber, issue }) =>
                "Pages " + 2 * sceneNumber + "–" + (2 * sceneNumber + 1) + " · " + issue,
            )
            .join("\n\n")
        : "No continuity issues flagged across the 11 scenes.";
      await ctx.db.insert("creations", {
        bookId: book._id,
        userId: book.userId,
        title: book.title,
        kind: "artReview",
        input: report.input,
        output: report.output,
        text,
        images: [],
      });
    }
    // The reader may have edited the words or artwork during the review.
    if (active) {
      await ctx.db.patch(book._id, {
        artReview: {
          jobId,
          status: report ? "checked" : "unavailable",
          issues: report?.issues ?? [],
        },
      });
    }
  },
});
