"use client";

import { useAction } from "convex/react";
import { useState } from "react";
import dynamic from "next/dynamic";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PRICING, usd } from "../../../convex/lib/pricing";
import { Button } from "@/components/ui/button";

const PaymentForm = dynamic(() => import("./PaymentForm").then((m) => m.PaymentForm));

export function BookPayment({ bookId, revision = false }: { bookId: Id<"books">; revision?: boolean }) {
  const generationIntent = useAction(api.payments.actions.createGenerationPaymentIntent);
  const revisionIntent = useAction(api.payments.actions.createRegenerationPaymentIntent);
  const [checkout, setCheckout] = useState<{ clientSecret: string; amount: number }>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const amount = revision ? PRICING.regeneration : PRICING.generation;

  async function openCheckout() {
    setLoading(true);
    setError("");
    try {
      const payment = revision ? await revisionIntent({ bookId }) : await generationIntent({ bookId });
      if (!payment.clientSecret || payment.amount !== amount) throw new Error();
      setCheckout({ amount, clientSecret: payment.clientSecret });
    } catch {
      setError("Couldn’t open checkout. Your book is saved. Please try again later.");
    } finally {
      setLoading(false);
    }
  }

  if (!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY) {
    return <p className="text-sm text-gray-600">Checkout is unavailable on this installation.</p>;
  }
  if (checkout) {
    return (
      <PaymentForm
        {...checkout}
        description={revision ? "One illustration revision" : "Digital book"}
        returnUrl={window.location.origin + window.location.pathname}
        onCancel={() => setCheckout(undefined)}
        onSuccess={() => {
          /* The signed webhook updates the live book query. */
        }}
      />
    );
  }
  return (
    <div className="space-y-3">
      <Button onClick={openCheckout} isLoading={loading}>
        {revision ? "Add a revision" : "Continue to checkout"} · {usd(amount)}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
