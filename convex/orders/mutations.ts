import { canAdvance } from "../lulu/events";
import { mutation, internalMutation } from "../_generated/server";
import { v } from "convex/values";
import {
  getAuthenticatedUser,
  verifyBookOwnership,
  verifyOrderOwnership,
} from "../lib/authHelpers";

import { calculateOrderTotal, PRICING } from "../lib/config";

export const createOrder = internalMutation({
  args: {
    bookId: v.id("books"),
    quantity: v.number(),
    shippingAddress: v.object({
      name: v.string(),
      street1: v.string(),
      street2: v.optional(v.string()),
      city: v.string(),
      state: v.string(),
      postalCode: v.string(),
      country: v.string(),
      phone: v.optional(v.string()),
    }),
    shippingMethod: v.string(),
    shippingCost: v.number(),
  },
  handler: async (ctx, args) => {
    if (!PRICING.hardcover.checkoutEnabled) throw new Error("Hardcover orders are not open yet.");
    const user = await getAuthenticatedUser(ctx);
    await verifyBookOwnership(ctx, args.bookId, user);

    // Calculate print cost server-side based on page count
    const pages = await ctx.db
      .query("pages")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .collect();

    const { printCost, shippingCost, taxAmount, totalAmount } = calculateOrderTotal(
      pages.length,
      args.quantity,
      args.shippingCost,
    );

    const now = Date.now();
    return await ctx.db.insert("orders", {
      bookId: args.bookId,
      userId: user._id,
      quantity: args.quantity,
      shippingAddress: args.shippingAddress,
      shippingMethod: args.shippingMethod,
      printCost,
      shippingCost,
      taxAmount,
      totalAmount,
      status: "pending_payment",
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateOrderStatus = internalMutation({
  args: {
    orderId: v.id("orders"),
    status: v.union(
      v.literal("pending_payment"),
      v.literal("paid"),
      v.literal("submitted_to_lulu"),
      v.literal("printing"),
      v.literal("shipped"),
      v.literal("delivered"),
      v.literal("cancelled"),
    ),
  },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (args.status === "paid" && order?.status !== "pending_payment") return;
    await ctx.db.patch(args.orderId, {
      status: args.status,
      updatedAt: Date.now(),
    });
  },
});

export const updateOrderPaymentIntent = internalMutation({
  args: {
    orderId: v.id("orders"),
    stripePaymentIntentId: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.orderId, {
      stripePaymentIntentId: args.stripePaymentIntentId,
      updatedAt: Date.now(),
    });
  },
});

// Only a settled test payment and a finalized, owned book can enter this path.
// A submission with an ambiguous response stays locked for manual reconciliation.
export const claimLuluSubmission = internalMutation({
  args: {
    orderId: v.id("orders"),
    cover: v.id("_storage"),
    interior: v.id("_storage"),
    bookUpdated: v.number(),
  },
  handler: async (ctx, args) => {
    if (!PRICING.hardcover.checkoutEnabled || process.env.LULU_ALLOW_SANDBOX_ORDERS !== "true")
      throw new Error("Print orders are disabled.");
    const order = await ctx.db.get(args.orderId);
    if (
      !order ||
      order.status !== "paid" ||
      order.luluOrderId ||
      order.luluPrintJobId ||
      order.luluSubmitting ||
      !order.stripePaymentIntentId
    )
      throw new Error("Order is not eligible.");
    const intent = order.stripePaymentIntentId;
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_stripe", (q) => q.eq("stripePaymentIntentId", intent))
      .unique();
    if (
      !payment ||
      payment.live !== false ||
      payment.status !== "succeeded" ||
      payment.type !== "print_order" ||
      payment.userId !== order.userId ||
      payment.orderId !== order._id ||
      payment.amount !== order.totalAmount
    )
      throw new Error("A verified test payment is required.");
    const book = await ctx.db.get(order.bookId);
    if (
      !book ||
      book.status !== "finalized" ||
      book.userId !== order.userId ||
      book.updatedAt !== args.bookUpdated ||
      book.printProof?.bookUpdated !== book.updatedAt ||
      book.coverPdfId !== args.cover ||
      book.interiorPdfId !== args.interior
    )
      throw new Error("The book changed. Check the files again.");
    const pages = await ctx.db
      .query("pages")
      .withIndex("by_book_page", (q) => q.eq("bookId", book._id))
      .collect();
    const revision = book.printProof.pages;
    if (pages.length !== revision.length || pages.some((p, i) => p.updatedAt !== revision[i]))
      throw new Error("The pages changed. Check the files again.");
    await ctx.db.patch(order._id, { luluSubmitting: true, updatedAt: Date.now() });
  },
});

export const recordLuluSubmission = internalMutation({
  args: { orderId: v.id("orders"), jobId: v.string() },
  handler: async (ctx, { orderId, jobId }) => {
    const order = await ctx.db.get(orderId);
    if (!order?.luluSubmitting || order.luluOrderId) throw new Error("Submission is not pending.");
    await ctx.db.patch(orderId, {
      status: "submitted_to_lulu",
      luluOrderId: jobId,
      luluPrintJobId: jobId,
      luluSandbox: true,
      luluSubmitting: undefined,
      updatedAt: Date.now(),
    });
  },
});

export const applyLuluStatus = internalMutation({
  args: {
    jobId: v.string(),
    externalId: v.string(),
    status: v.union(
      v.literal("submitted_to_lulu"),
      v.literal("printing"),
      v.literal("shipped"),
      v.literal("delivered"),
      v.literal("cancelled"),
    ),
    trackingNumber: v.optional(v.string()),
    trackingUrl: v.optional(v.string()),
  },
  handler: async (ctx, event) => {
    const id = ctx.db.normalizeId("orders", event.externalId);
    const order = id && (await ctx.db.get(id));
    if (
      !order?.luluSandbox ||
      order.luluOrderId !== event.jobId ||
      !canAdvance(order.status, event.status)
    )
      return false;
    const trackingNumber = event.trackingNumber || order.trackingNumber;
    const trackingUrl = event.trackingUrl || order.trackingUrl;
    if (
      order.status === event.status &&
      order.trackingNumber === trackingNumber &&
      order.trackingUrl === trackingUrl
    )
      return false;
    await ctx.db.patch(order._id, {
      status: event.status,
      trackingNumber,
      trackingUrl,
      updatedAt: Date.now(),
    });
    return true;
  },
});

export const cancelOrder = mutation({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    const order = await verifyOrderOwnership(ctx, args.orderId, user);

    // Only allow cancellation for certain statuses
    const cancellableStatuses = ["pending_payment", "paid"];
    if (order.luluSubmitting || !cancellableStatuses.includes(order.status as string)) {
      throw new Error("Order cannot be cancelled at this stage");
    }

    await ctx.db.patch(args.orderId, {
      status: "cancelled",
      updatedAt: Date.now(),
    });
  },
});
