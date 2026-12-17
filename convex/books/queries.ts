import { pictureIdeas } from "../lib/bookLayout";
import { getRenderAccess, renderTier } from "../lib/renderAccess";
import type { Doc } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { v } from "convex/values";
import { getOptionalAuthenticatedUser } from "../lib/authHelpers";

function publicBook({ pendingStory, ...book }: Doc<"books">) {
  return book;
}

async function coverUrl(ctx: QueryCtx, book: Doc<"books">) {
  const id = book.coverImageId ?? book.previewCoverId;
  return id ? ctx.storage.getUrl(id) : null;
}

export const listUserBooks = query({
  args: {},
  handler: async (ctx) => {
    const user = await getOptionalAuthenticatedUser(ctx);
    if (!user) {
      return [];
    }

    const books = await ctx.db
      .query("books")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .collect();
    return Promise.all(
      books.map(async (book) => ({
        ...publicBook(book),
        coverUrl: await coverUrl(ctx, book),
      })),
    );
  },
});

export const getBook = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    const user = await getOptionalAuthenticatedUser(ctx);
    const book = await ctx.db.get(args.bookId);

    if (!book) return null;

    // Only return the book if the user owns it
    if (!user || book.userId !== user._id) {
      return null;
    }

    return publicBook(book);
  },
});

export const getBookWithPages = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    const user = await getOptionalAuthenticatedUser(ctx);
    const book = await ctx.db.get(args.bookId);

    if (!book) return null;

    // Only return the book if the user owns it
    if (!user || book.userId !== user._id) {
      return null;
    }

    const pages = await ctx.db
      .query("pages")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .order("asc")
      .collect();

    const characters = await ctx.db
      .query("characters")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .collect();

    return { ...publicBook(book), pages, characters };
  },
});

export const illustrationStatus = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, { bookId }) => {
    const user = await getOptionalAuthenticatedUser(ctx);
    const book = await ctx.db.get(bookId);
    if (!user || !book || book.userId !== user._id) return null;
    const access = await getRenderAccess(ctx, book);
    const editing = book.awaitingApproval && access.size;
    const pages = editing
      ? await ctx.db
          .query("pages")
          .withIndex("by_book_page", (q) => q.eq("bookId", bookId))
          .collect()
      : null;
    return {
      ...access,
      title: book.title,
      byline: book.coverByline,
      status: book.status,
      storyWritten: !!book.pairedSpreads,
      choices:
        editing && book.preferences
          ? {
              preferences: book.preferences,
              setting: book.setting,
              artStyle: book.artStyle,
              characters: (
                await ctx.db
                  .query("characters")
                  .withIndex("by_book_order", (q) => q.eq("bookId", bookId))
                  .collect()
              ).map(({ _id, name, illustrationNotes }) => ({ _id, name, illustrationNotes })),
            }
          : null,
      manuscript:
        pages
          ?.filter((p) => p.pageType === "story" || p.pageType === "back_cover")
          .map((p) => p.textContent) ?? null,
      pictures: pages?.some((page) => page.plannedText !== undefined)
        ? pictureIdeas(pages)
        : undefined,
      coverUrl: await coverUrl(ctx, book),
      ready:
        renderTier(book.coverSize) === access.size &&
        !!book.coverImageId &&
        book.status !== "generating",
    };
  },
});
