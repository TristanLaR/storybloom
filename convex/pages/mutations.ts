import { reserveRender } from "../lib/renderQueue";
import { getRenderEntitlement } from "../lib/renderAccess";
import { isTextPage, pageTextLimit } from "../lib/bookLayout";
import { BOOK_SPECS } from "../lib/config";
import { detectPromptInjection, quickModerationCheck } from "../moderation/contentFilter";
import { internalMutation, mutation } from "../_generated/server";
import { v } from "convex/values";
import { getAuthenticatedUser, verifyBookOwnership, verifyPageOwnership } from "../lib/authHelpers";

export const createPage = internalMutation({
  args: {
    bookId: v.id("books"),
    pageNumber: v.number(),
    pageType: v.union(
      v.literal("title"),
      v.literal("story"),
      v.literal("back_cover"),
      v.literal("dedication"),
    ),
    textContent: v.string(),
    textPosition: v.union(v.literal("top"), v.literal("middle"), v.literal("bottom")),
    imagePrompt: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    return await ctx.db.insert("pages", {
      ...args,
      imageGenerationCount: 0,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updatePageImage = internalMutation({
  args: {
    pageId: v.id("pages"),
    imageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.pageId, {
      imageId: args.imageId,
      updatedAt: Date.now(),
    });
  },
});

export const updatePagePrompt = internalMutation({
  args: {
    pageId: v.id("pages"),
    imagePrompt: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.pageId, {
      imagePrompt: args.imagePrompt,
      updatedAt: Date.now(),
    });
  },
});

export const incrementRegenerationCount = internalMutation({
  args: {
    pageId: v.id("pages"),
  },
  handler: async (ctx, args) => {
    const page = await ctx.db.get(args.pageId);
    if (!page) {
      throw new Error("Page not found");
    }

    await ctx.db.patch(args.pageId, {
      imageGenerationCount: page.imageGenerationCount + 1,
      updatedAt: Date.now(),
    });
  },
});

export const updatePageText = mutation({
  args: {
    pageId: v.id("pages"),
    textContent: v.string(),
    fontSize: v.optional(v.number()),
    textPosition: v.optional(v.union(v.literal("top"), v.literal("middle"), v.literal("bottom"))),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    const { page, book } = await verifyPageOwnership(ctx, args.pageId, user);
    if (
      book.pictureAndText &&
      (page.pageType === "title" ||
        !isTextPage(page, true) ||
        (page.pageType !== "dedication" && !args.textContent.trim()) ||
        args.textContent.length > pageTextLimit(page.pageNumber))
    )
      throw new Error("Add the words to the facing text page.");
    if (args.fontSize !== undefined && ![12, 14, 16, 18, 20, 24].includes(args.fontSize))
      throw new Error("Invalid text size.");

    const updates: Record<string, unknown> = {
      textContent: args.textContent,
      updatedAt: Date.now(),
    };

    if (args.fontSize) updates.fontSize = args.fontSize;
    if (args.textPosition) {
      updates.textPosition = args.textPosition;
    }

    const storyChanged = page.pageType !== "dedication" && page.textContent !== args.textContent;
    await ctx.db.patch(args.pageId, updates);
    await ctx.db.patch(page.bookId, {
      ...(storyChanged && { artReview: undefined }),
      ...(page.pageType === "dedication" && book.preferences
        ? { preferences: { ...book.preferences, dedication: args.textContent } }
        : {}),
      interiorPdfId: undefined,
      updatedAt: Date.now(),
    });
  },
});

export const deletePage = mutation({
  args: { pageId: v.id("pages") },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    await verifyPageOwnership(ctx, args.pageId, user);

    await ctx.db.delete(args.pageId);
  },
});

export const reorderPages = mutation({
  args: {
    bookId: v.id("books"),
    pageIds: v.array(v.id("pages")),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    const book = await verifyBookOwnership(ctx, args.bookId, user);

    const current = await ctx.db
      .query("pages")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .collect();
    if (args.pageIds.length !== current.length || new Set(args.pageIds).size !== current.length)
      throw new Error("Invalid page list.");
    await ctx.db.patch(args.bookId, {
      artReview: undefined,
      interiorPdfId: undefined,
      updatedAt: Date.now(),
    });
    // Validate that all pages belong to this book
    const pages = await Promise.all(args.pageIds.map((pageId) => ctx.db.get(pageId)));

    for (const page of pages) {
      if (!page || page.bookId !== args.bookId) {
        throw new Error("Invalid page ID or page does not belong to this book");
      }
    }

    if (book.pairedSpreads) {
      if (
        pages[0]?.pageType !== "title" ||
        (pages.at(-1)?.pageType !== "back_cover" && pages.at(-1)?.pageType !== "dedication")
      )
        throw new Error("Keep the first and last pages in place.");
      for (let index = 1; index < pages.length - 1; index += 2) {
        const left = pages[index];
        const right = pages[index + 1];
        if (
          left?.pageType !== "story" ||
          right?.pageType !== "story" ||
          left.pageNumber % 2 ||
          right.pageNumber !== left.pageNumber + 1
        )
          throw new Error("Move both pages of each spread together.");
      }
    }

    // Update page numbers in the new order
    const now = Date.now();
    await Promise.all(
      args.pageIds.map((pageId, index) =>
        ctx.db.patch(pageId, {
          pageNumber: index + 1,
          updatedAt: now,
        }),
      ),
    );
  },
});

// Positions are fractions of the canvas, independent of preview and PDF size.
export const moveLayer = mutation({
  args: {
    pageId: v.id("pages"),
    imageId: v.id("_storage"),
    x: v.number(),
    y: v.number(),
    scale: v.number(),
  },
  handler: async (ctx, { pageId, imageId, x, y, scale }) => {
    const { page } = await verifyPageOwnership(ctx, pageId, await getAuthenticatedUser(ctx));
    if (
      ![x, y, scale].every(Number.isFinite) ||
      Math.abs(x) > 1 ||
      Math.abs(y) > 1 ||
      scale < 0.1 ||
      scale > 2
    ) {
      throw new Error("Invalid layer position.");
    }
    if (!page.layers?.some((l) => l.imageId === imageId)) throw new Error("Layer not found.");
    const layers = page.layers.map((l) => (l.imageId === imageId ? { ...l, x, y, scale } : l));
    await ctx.db.patch(pageId, { layers, updatedAt: Date.now() });
    await ctx.db.patch(page.bookId, {
      artReview: undefined,
      interiorPdfId: undefined,
      updatedAt: Date.now(),
    });
  },
});

// Keep the generated scene breaks internal while the parent edits the prose.
// Save and reserve the first illustration in the same transaction on approval.
export const saveManuscript = mutation({
  args: { bookId: v.id("books"), text: v.array(v.string()), approve: v.boolean() },
  handler: async (ctx, { bookId, text, approve }) => {
    const book = await verifyBookOwnership(ctx, bookId, await getAuthenticatedUser(ctx));
    if (!book.awaitingApproval || !(await getRenderEntitlement(ctx, book)).size)
      throw new Error("This book is not waiting for review.");
    const pages = await ctx.db
      .query("pages")
      .withIndex("by_book_page", (q) => q.eq("bookId", bookId))
      .collect();
    if (
      pages.length !== BOOK_SPECS.totalPages ||
      text.length !== pages.length - 1 ||
      pages.some((p, i) => p.pageNumber !== i + 1)
    )
      throw new Error("Missing story pages.");
    const now = Date.now();
    // Previously written, unillustrated drafts adopt the same layout on first save.
    for (const [i, line] of text.entries()) {
      const page = pages[i + 1];
      const dedication = page.pageNumber === BOOK_SPECS.totalPages;
      if (
        isTextPage(page, true)
          ? (!dedication && approve && !line.trim()) ||
            line.length > pageTextLimit(page.pageNumber) ||
            !quickModerationCheck(line).isClean ||
            detectPromptInjection(line).detected
          : line !== ""
      )
        throw new Error("Check the draft and dedication.");
      if (
        page.textContent !== line ||
        page.textPosition !== "middle" ||
        (dedication && page.pageType !== "dedication")
      )
        await ctx.db.patch(page._id, {
          textContent: line,
          textPosition: "middle",
          updatedAt: now,
          ...(dedication ? { pageType: "dedication" as const, imagePrompt: "" } : {}),
        });
    }
    if (pages[0].textPosition !== "middle")
      await ctx.db.patch(pages[0]._id, { textPosition: "middle", updatedAt: now });
    const updated = {
      pictureAndText: true,
      awaitingApproval: !approve,
      updatedAt: now,
      ...(book.preferences
        ? { preferences: { ...book.preferences, dedication: text.at(-1)! } }
        : {}),
    };
    await ctx.db.patch(bookId, updated);
    if (approve) await reserveRender(ctx, { ...book, ...updated }, "story");
  },
});
