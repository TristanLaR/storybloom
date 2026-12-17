import { isTextPage } from "../lib/bookLayout";
import { BOOK_SPECS } from "../lib/config";
import { hardcover } from "../lulu/product";
import { query, internalQuery } from "../_generated/server";
import { v } from "convex/values";
import { getOptionalAuthenticatedUser } from "../lib/authHelpers";

export const getOrder = query({
  args: { orderId: v.string() },
  handler: async (ctx, args) => {
    const user = await getOptionalAuthenticatedUser(ctx);
    const orderId = ctx.db.normalizeId("orders", args.orderId);
    if (!orderId) return null;
    const order = await ctx.db.get(orderId);

    if (!order) return null;

    // Only return the order if the user owns it
    if (!user || order.userId !== user._id) {
      return null;
    }

    return order;
  },
});

export const getOrderInternal = internalQuery({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.orderId);
  },
});

export const getUserOrders = query({
  args: {},
  handler: async (ctx) => {
    const user = await getOptionalAuthenticatedUser(ctx);
    if (!user) {
      return [];
    }

    return await ctx.db
      .query("orders")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .collect();
  },
});

export const getBookOrders = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    const user = await getOptionalAuthenticatedUser(ctx);
    if (!user) {
      return [];
    }

    // First verify the user owns the book
    const book = await ctx.db.get(args.bookId);
    if (!book || book.userId !== user._id) {
      return [];
    }

    return await ctx.db
      .query("orders")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .order("desc")
      .collect();
  },
});

export const getOrderByLuluId = internalQuery({
  args: { luluOrderId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("orders")
      .withIndex("by_lulu_order", (q) => q.eq("luluOrderId", args.luluOrderId))
      .collect();
  },
});

export const hardcoverPreview = query({
  args: { bookId: v.string() },
  handler: async (ctx, { bookId }) => {
    const user = await getOptionalAuthenticatedUser(ctx);
    if (!user) return null;
    const sandbox =
      /^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(process.env.CONVEX_SITE_URL ?? "") ||
      user._id === process.env.STORYBLOOM_TESTER_ID;
    const configured =
      sandbox &&
      !!(process.env.LULU_SANDBOX_KEY?.trim() && process.env.LULU_SANDBOX_SECRET?.trim());
    if (bookId === "sample")
      return {
        sandbox,
        sample: true,
        title: "The Little Dragon’s First Flight",
        byline: undefined,
        pageCount: BOOK_SPECS.totalPages,
        coverUrl: "/storybloom/flight.webp",
        configured,
        canCheck: false,
        illustrated: false,
      };
    const id = ctx.db.normalizeId("books", bookId);
    const book = id && (await ctx.db.get(id));
    if (!book || book.userId !== user._id) return null;
    const pages = await ctx.db
      .query("pages")
      .withIndex("by_book_page", (q) => q.eq("bookId", book._id))
      .collect();
    const cover = book.coverImageId ?? book.previewCoverId;
    const illustrated =
      !!book.coverImageId &&
      !book.awaitingApproval &&
      book.status !== "generating" &&
      pages.length >= hardcover.minPages &&
      pages.length <= hardcover.maxPages &&
      pages.every(
        (p, i) =>
          p.pageNumber === i + 1 &&
          (p.pageType === "dedication" ||
            (isTextPage(p, book.pictureAndText) ? !!p.textContent.trim() : !!p.imageId)),
      );
    return {
      sandbox,
      sample: false,
      title: book.title,
      byline: book.coverByline,
      pageCount: pages.length || BOOK_SPECS.totalPages,
      coverUrl: cover ? await ctx.storage.getUrl(cover) : null,
      configured,
      illustrated,
      canCheck: illustrated && configured && !!process.env.CONVEX_CLOUD_URL?.startsWith("https://"),
    };
  },
});
