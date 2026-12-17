"use node";

import { action, internalAction } from "../_generated/server";
import { v } from "convex/values";
import { api, internal } from "../_generated/api";
import Stripe from "stripe";
import type { OrderRecord } from "../types";

import { PRICING } from "../lib/pricing";
import type { ActionCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

// Initialize Stripe
function getStripe(): Stripe {
  const apiKey = process.env.STRIPE_SECRET_KEY;
  if (!apiKey) {
    throw new Error("STRIPE_SECRET_KEY environment variable is not set");
  }
  return new Stripe(apiKey, { apiVersion: "2025-12-15.clover" });
}

async function currentUser(ctx: ActionCtx) {
  const user = await ctx.runQuery(api.users.queries.currentUser, {});
  if (!user) throw new Error("Authentication required");
  return user;
}

// Create a payment intent for book generation
export const createGenerationPaymentIntent = action({
  args: {
    bookId: v.id("books"),
  },
  handler: async (ctx, args) => {
    const user = await currentUser(ctx);
    const stripe = getStripe();

    // Get book details and verify ownership
    const book = await ctx.runQuery(internal.books.internalQueries.getBookInternal, {
      bookId: args.bookId,
    });

    if (!book) {
      throw new Error("Book not found");
    }

    if (book.userId !== user._id) {
      throw new Error("You don't have permission to access this book");
    }

    if (!process.env.OPENAI_API_KEY?.trim() || !process.env.STRIPE_WEBHOOK_SECRET) {
      throw new Error("Book generation is not configured yet.");
    }
    const access = await ctx.runQuery(api.books.queries.illustrationStatus, { bookId: args.bookId });
    if (!access || access.size) throw new Error("This book is already available.");
    // Create or get Stripe customer
    let customerId = user.stripeCustomerId;

    if (!customerId) {
      const customer = await stripe.customers.create(
        {
          email: user.email || undefined,
          name: user.name || undefined,
          metadata: {
            userId: user._id,
          },
        },
        { idempotencyKey: `customer_${user._id}` },
      );
      customerId = customer.id;

      // Update user with Stripe customer ID
      await ctx.runMutation(internal.users.mutations.updateStripeCustomerId, {
        userId: user._id,
        stripeCustomerId: customerId,
      });
    }

    // Generate idempotency key to prevent duplicate payments
    const idempotencyKey = `generation_${user._id}_${args.bookId}_${PRICING.generation}`;

    // Create payment intent with idempotency key
    const paymentIntent = await stripe.paymentIntents.create(
      {
        amount: PRICING.generation,
        currency: "usd",
        customer: customerId,
        metadata: {
          type: "generation",
          bookId: args.bookId,
          userId: user._id,
        },
        description: "StoryBloom digital book",
      },
      {
        idempotencyKey,
      },
    );

    // Create payment record
    await ctx.runMutation(internal.payments.mutations.createPaymentRecord, {
      userId: user._id,
      bookId: args.bookId,
      type: "generation",
      amount: PRICING.generation,
      stripePaymentIntentId: paymentIntent.id,
      status: "pending",
    });

    return {
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      amount: PRICING.generation,
    };
  },
});

// Create a payment intent for image regeneration
export const createRegenerationPaymentIntent = action({
  args: {
    bookId: v.id("books"),
    pageId: v.optional(v.id("pages")),
    count: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await currentUser(ctx);
    const stripe = getStripe();
    const count = args.count ?? 1;
    if (!Number.isSafeInteger(count) || count < 1 || count > 100)
      throw new Error("Invalid revision count.");
    const access = await ctx.runQuery(api.books.queries.illustrationStatus, { bookId: args.bookId });
    if (!process.env.OPENAI_API_KEY?.trim() || !process.env.STRIPE_WEBHOOK_SECRET)
      throw new Error("Checkout is unavailable.");
    const isTestCheckout = /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY ?? "");
    if (
      access?.size !== (isTestCheckout ? "1K" : "high") ||
      !access.ready ||
      access.job?.status !== "completed" ||
      access.remaining > 0
    )
      throw new Error("Use your included revisions first.");
    const amount = PRICING.regeneration * count;

    // Verify book ownership
    const book = await ctx.runQuery(internal.books.internalQueries.getBookInternal, {
      bookId: args.bookId,
    });

    if (!book || book.userId !== user._id) {
      throw new Error("You don't have permission to access this book");
    }

    let customerId = user.stripeCustomerId;

    if (!customerId) {
      const customer = await stripe.customers.create(
        {
          email: user.email || undefined,
          name: user.name || undefined,
          metadata: {
            userId: user._id,
          },
        },
        { idempotencyKey: `customer_${user._id}` },
      );
      customerId = customer.id;

      await ctx.runMutation(internal.users.mutations.updateStripeCustomerId, {
        userId: user._id,
        stripeCustomerId: customerId,
      });
    }

    // Generate idempotency key
    const idempotencyKey = `revision_${user._id}_${args.bookId}_${access.job._id}_${amount}`;

    // Create payment intent with idempotency key
    const paymentIntent = await stripe.paymentIntents.create(
      {
        amount,
        currency: "usd",
        customer: customerId,
        metadata: {
          type: "regeneration",
          bookId: args.bookId,
          userId: user._id,
          pageId: args.pageId || "",
          count: String(count),
        },
        description: `Image regeneration (${count}x)`,
      },
      {
        idempotencyKey,
      },
    );

    // Create payment record
    await ctx.runMutation(internal.payments.mutations.createPaymentRecord, {
      userId: user._id,
      bookId: args.bookId,
      type: "regeneration",
      amount,
      stripePaymentIntentId: paymentIntent.id,
      status: "pending",
    });

    return {
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      amount,
    };
  },
});

// Create a payment intent for print orders
export const createPrintOrderPaymentIntent = action({
  args: {
    orderId: v.id("orders"),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ clientSecret: string | null; paymentIntentId: string; amount: number }> => {
    if (!PRICING.hardcover.checkoutEnabled) throw new Error("Hardcover orders are not open yet.");
    const user = await currentUser(ctx);
    const stripe = getStripe();

    // Get order details and verify ownership
    const order = (await ctx.runQuery(internal.orders.queries.getOrderInternal, {
      orderId: args.orderId,
    })) as OrderRecord | null;

    if (!order) {
      throw new Error("Order not found");
    }

    if (order.userId !== user._id) {
      throw new Error("You don't have permission to access this order");
    }

    // Use the server-calculated total amount from the order (not from client)
    const amount: number = order.totalAmount;

    let customerId = user.stripeCustomerId;

    if (!customerId) {
      const customer = await stripe.customers.create(
        {
          email: user.email || undefined,
          name: user.name || undefined,
          metadata: {
            userId: user._id,
          },
        },
        { idempotencyKey: `customer_${user._id}` },
      );
      customerId = customer.id;

      await ctx.runMutation(internal.users.mutations.updateStripeCustomerId, {
        userId: user._id,
        stripeCustomerId: customerId,
      });
    }

    // Generate idempotency key for the order
    const idempotencyKey = `print_order_${user._id}_${args.orderId}_${amount}`;

    // Create payment intent with idempotency key
    const paymentIntent = await stripe.paymentIntents.create(
      {
        amount,
        currency: "usd",
        customer: customerId,
        metadata: {
          type: "print_order",
          orderId: args.orderId,
          userId: user._id,
          bookId: order.bookId || null,
        },
        description: `Print order #${args.orderId}`,
        shipping: {
          name: order.shippingAddress.name,
          address: {
            line1: order.shippingAddress.street1,
            line2: order.shippingAddress.street2 || undefined,
            city: order.shippingAddress.city,
            state: order.shippingAddress.state,
            postal_code: order.shippingAddress.postalCode,
            country: order.shippingAddress.country,
          },
        },
      },
      {
        idempotencyKey,
      },
    );

    // Create payment record
    await ctx.runMutation(internal.payments.mutations.createPaymentRecord, {
      userId: user._id,
      orderId: args.orderId,
      type: "print_order",
      amount,
      stripePaymentIntentId: paymentIntent.id,
      status: "pending",
    });

    // Update order with payment intent ID
    await ctx.runMutation(internal.orders.mutations.updateOrderPaymentIntent, {
      orderId: args.orderId,
      stripePaymentIntentId: paymentIntent.id,
    });

    return {
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      amount,
    };
  },
});

// Verify and process webhook event (internal - called from HTTP handler)
export const processWebhookEvent = internalAction({
  args: {
    payload: v.string(),
    signature: v.string(),
  },
  handler: async (ctx, args) => {
    const stripe = getStripe();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!webhookSecret) {
      throw new Error("STRIPE_WEBHOOK_SECRET environment variable is not set");
    }

    let event: Stripe.Event;

    try {
      event = stripe.webhooks.constructEvent(args.payload, args.signature, webhookSecret);
    } catch (err) {
      throw new Error(`Webhook signature verification failed: ${(err as Error).message}`);
    }

    // Handle the event
    switch (event.type) {
      case "payment_intent.succeeded": {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;

        await ctx.runMutation(internal.payments.mutations.updatePaymentStatus, {
          stripePaymentIntentId: paymentIntent.id,
          status: "succeeded",
          live: paymentIntent.livemode,
          amountReceived: paymentIntent.amount_received,
          currency: paymentIntent.currency,
        });

        // Handle based on payment type
        const metadata = paymentIntent.metadata;

        if (metadata.type === "print_order" && metadata.orderId) {
          await ctx.runMutation(internal.orders.mutations.updateOrderStatus, {
            orderId: metadata.orderId as Id<"orders">,
            status: "paid",
          });
        }

        break;
      }

      case "payment_intent.payment_failed": {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;

        await ctx.runMutation(internal.payments.mutations.updatePaymentStatus, {
          stripePaymentIntentId: paymentIntent.id,
          status: "failed",
        });

        break;
      }

      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge;

        if (charge.payment_intent) {
          await ctx.runMutation(internal.payments.mutations.updatePaymentStatus, {
            stripePaymentIntentId: charge.payment_intent as string,
            status: "refunded",
          });
        }

        break;
      }

      default:
        console.log(`Unhandled event type: ${event.type}`);
    }

    return { received: true };
  },
});
