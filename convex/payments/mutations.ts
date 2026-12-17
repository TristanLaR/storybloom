import { internalMutation } from "../_generated/server";
import { renderTier } from "../lib/renderAccess";
import { reserveRender } from "../lib/renderQueue";
import { PRICING } from "../lib/pricing";
import { v } from "convex/values";

export const createPaymentRecord = internalMutation({
  args: {
    userId: v.id("users"),
    bookId: v.optional(v.id("books")),
    orderId: v.optional(v.id("orders")),
    type: v.union(v.literal("generation"), v.literal("print_order"), v.literal("regeneration")),
    amount: v.number(),
    stripePaymentIntentId: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("succeeded"),
      v.literal("failed"),
      v.literal("refunded"),
    ),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("payments")
      .withIndex("by_stripe", (q) => q.eq("stripePaymentIntentId", args.stripePaymentIntentId))
      .unique();
    if (existing) return existing._id;
    return await ctx.db.insert("payments", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

export const updatePaymentStatus = internalMutation({
  args: {
    amountReceived: v.optional(v.number()),
    currency: v.optional(v.string()),
    live: v.optional(v.boolean()),
    stripePaymentIntentId: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("succeeded"),
      v.literal("failed"),
      v.literal("refunded"),
    ),
  },
  handler: async (ctx, args) => {
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_stripe", (q) => q.eq("stripePaymentIntentId", args.stripePaymentIntentId))
      .first();

    if (!payment || payment.status === "refunded" || payment.status === args.status) return;
    if (payment.status === "succeeded" && args.status !== "refunded") return;
    if (
      args.status === "succeeded" &&
      (args.currency !== "usd" || payment.amount !== args.amountReceived || args.live === undefined)
    ) {
      throw new Error("Payment amount, currency or mode mismatch.");
    }
    await ctx.db.patch(payment._id, { status: args.status, live: args.live });
    if (
      args.status === "succeeded" &&
      payment.type === "generation" &&
      payment.amount === PRICING.generation &&
      payment.bookId
    ) {
      const book = await ctx.db.get(payment.bookId);
      if (
        book &&
        book.userId === payment.userId &&
        renderTier(book.coverSize) !== (args.live ? "high" : "1K")
      ) {
        await reserveRender(ctx, book, "story");
      }
    }
  },
});

export const getPaymentByIntentId = internalMutation({
  args: {
    stripePaymentIntentId: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("payments")
      .withIndex("by_stripe", (q) => q.eq("stripePaymentIntentId", args.stripePaymentIntentId))
      .first();
  },
});
