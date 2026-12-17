"use node";

import { ConvexError, v } from "convex/values";
import { api, internal } from "../_generated/api";
import { action, internalAction, type ActionCtx } from "../_generated/server";
import { PRICING } from "../lib/pricing";
import { checkFile, credentials, LuluApiClient, type QuoteInput } from "./client";
import { printItem, testAddress, shippingLevel } from "./product";
import { jobEvent } from "./events";

const estimateArgs = { bookId: v.string(), quantity: v.number(), destination: v.number() };

async function quoteInput(
  ctx: ActionCtx,
  args: { bookId: string; quantity: number; destination: number },
): Promise<QuoteInput> {
  const preview = await ctx.runQuery(api.orders.queries.hardcoverPreview, { bookId: args.bookId });
  if (!preview?.sandbox) throw new ConvexError("Sign in and choose a book you own.");
  printItem(preview.pageCount, args.quantity);
  return {
    address: testAddress(args.destination),
    pageCount: preview.pageCount,
    quantity: args.quantity,
  };
}

export const calculateShippingOptions = action({
  args: estimateArgs,
  handler: async (ctx, args): Promise<Awaited<ReturnType<LuluApiClient["shipping"]>>> => {
    const input = await quoteInput(ctx, args);
    try {
      return await new LuluApiClient().shipping(input);
    } catch {
      throw new ConvexError("Lulu’s sandbox couldn’t return delivery options. Try again later.");
    }
  },
});

export const calculatePrintCost = action({
  args: { ...estimateArgs, level: v.string() },
  handler: async (ctx, args): Promise<Awaited<ReturnType<LuluApiClient["quote"]>>> => {
    const input = await quoteInput(ctx, args);
    if (!credentials())
      throw new ConvexError("Set up Lulu sandbox credentials to check the full cost.");
    try {
      return await new LuluApiClient().quote(input, shippingLevel(args.level));
    } catch {
      throw new ConvexError("Lulu couldn’t quote this delivery method. Try a different option.");
    }
  },
});

export const checkPrintFiles = action({
  args: { bookId: v.id("books") },
  handler: async (
    ctx,
    { bookId },
  ): Promise<{
    interior: Awaited<ReturnType<typeof checkFile>>;
    cover: Awaited<ReturnType<typeof checkFile>>;
    lowResolution: boolean;
    interiorUrl: string;
    coverUrl: string;
  }> => {
    const preview = await ctx.runQuery(api.orders.queries.hardcoverPreview, { bookId });
    if (!preview?.canCheck || preview.sample)
      throw new ConvexError("Finish the artwork and connect a public HTTPS sandbox first.");
    const client = new LuluApiClient();
    try {
      const proof = await ctx.runAction(internal.pdf.actions.generatePrintProof, { bookId });
      if (proof.pageCount !== preview.pageCount) throw new Error("Print files changed.");
      const [interior, cover] = await Promise.all([
        checkFile(client, "interior", proof.interiorUrl, proof.pageCount),
        checkFile(client, "cover", proof.coverUrl, proof.pageCount),
      ]);
      return {
        interior,
        cover,
        lowResolution: proof.lowResolution,
        interiorUrl: proof.interiorUrl,
        coverUrl: proof.coverUrl,
      };
    } catch {
      throw new ConvexError(
        "We couldn’t complete the PDF check. Check the artwork and Lulu sandbox connection.",
      );
    }
  },
});

// No public action, Stripe callback, cron, or preview calls this function.
// A future fulfillment worker must explicitly enable test orders in code AND on the server.
export const submitPrintOrder = internalAction({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }): Promise<string> => {
    if (!PRICING.hardcover.checkoutEnabled || process.env.LULU_ALLOW_SANDBOX_ORDERS !== "true")
      throw new Error("Print orders are disabled.");
    const order = await ctx.runQuery(internal.orders.queries.getOrderInternal, { orderId });
    if (!order || order.status !== "paid" || order.luluOrderId || order.luluSubmitting)
      throw new Error("Order is not eligible.");
    const book = await ctx.runQuery(internal.books.internalQueries.getBookInternal, {
      bookId: order.bookId,
    });
    if (
      !book?.coverPdfId ||
      !book.interiorPdfId ||
      book.status !== "finalized" ||
      book.userId !== order.userId
    )
      throw new Error("Finalize and check the print files first.");
    const pages = await ctx.runQuery(internal.pages.queries.getBookPagesInternal, {
      bookId: book._id,
    });
    printItem(pages.length, order.quantity);
    const interiorUrl = await ctx.storage.getUrl(book.interiorPdfId),
      coverUrl = await ctx.storage.getUrl(book.coverPdfId);
    if (!interiorUrl || !coverUrl) throw new Error("Missing print files.");
    const client = new LuluApiClient();
    const input = {
      address: order.shippingAddress,
      quantity: order.quantity,
      pageCount: pages.length,
    };
    const quote = await client.quote(input, order.shippingMethod);
    if (quote.addressWarning || quote.currency !== "USD" || quote.total > order.totalAmount)
      throw new Error("Review the print quote before submission.");
    const checks = await Promise.all([
      checkFile(client, "interior", interiorUrl, pages.length),
      checkFile(client, "cover", coverUrl, pages.length),
    ]);
    if (checks.some((check) => check !== "passed"))
      throw new Error("Lulu could not validate the files.");
    const contactEmail = process.env.LULU_SANDBOX_CONTACT_EMAIL?.trim();
    if (!contactEmail) throw new Error("Configure a sandbox contact email.");
    await ctx.runMutation(internal.orders.mutations.claimLuluSubmission, {
      orderId,
      cover: book.coverPdfId,
      interior: book.interiorPdfId,
      bookUpdated: book.updatedAt,
    });
    const jobId = String(
      await client.submit({
        ...input,
        orderId,
        bookId: book._id,
        title: book.title,
        contactEmail,
        level: order.shippingMethod,
        interiorUrl,
        coverUrl,
      }),
    );
    await ctx.runMutation(internal.orders.mutations.recordLuluSubmission, { orderId, jobId });
    return jobId;
  },
});

export const checkOrderStatus = action({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }): Promise<boolean> => {
    const order = await ctx.runQuery(api.orders.queries.getOrder, { orderId });
    if (!order?.luluSandbox || !order.luluOrderId)
      throw new ConvexError("No sandbox print job for this order.");
    const event = jobEvent(await new LuluApiClient().status(Number(order.luluOrderId)));
    if (!event || event.externalId !== orderId || event.jobId !== order.luluOrderId)
      throw new ConvexError("Couldn’t match this print job.");
    return ctx.runMutation(internal.orders.mutations.applyLuluStatus, event);
  },
});
