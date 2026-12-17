import { verifyLuluSignature, jobEvent } from "./lulu/events";
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { auth } from "./auth";

const http = httpRouter();

// Add Convex Auth HTTP routes
auth.addHttpRoutes(http);

// Stripe webhook handler
http.route({
  path: "/stripe-webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const payload = await request.text();
    const signature = request.headers.get("stripe-signature");

    if (!signature) {
      return new Response("Missing stripe-signature header", { status: 400 });
    }

    try {
      await ctx.runAction(internal.payments.actions.processWebhookEvent, {
        payload,
        signature,
      });

      return new Response(JSON.stringify({ received: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } catch (error) {
      console.error("Stripe webhook error:", error);
      return new Response(JSON.stringify({ error: (error as Error).message }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
  }),
});

// Verify the exact body before parsing. Only sandbox jobs owned by this app can change.
http.route({
  path: "/lulu-webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.LULU_SANDBOX_SECRET?.trim();
    if (!secret) return new Response("Webhook is disabled", { status: 503 });
    const body = await request.arrayBuffer();
    if (!(await verifyLuluSignature(body, request.headers.get("Lulu-HMAC-SHA256"), secret)))
      return new Response("Invalid signature", { status: 401 });
    let message;
    try {
      message = JSON.parse(new TextDecoder().decode(body));
    } catch {
      return new Response("Invalid JSON", { status: 400 });
    }
    if (message?.topic !== "PRINT_JOB_STATUS_CHANGED") return new Response(null, { status: 204 });
    const event = jobEvent(message.data);
    if (event) await ctx.runMutation(internal.orders.mutations.applyLuluStatus, event);
    return new Response(null, { status: 204 });
  }),
});

// Health check endpoint
http.route({
  path: "/health",
  method: "GET",
  handler: httpAction(async () => {
    return new Response(JSON.stringify({ status: "ok", timestamp: new Date().toISOString() }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

export default http;
