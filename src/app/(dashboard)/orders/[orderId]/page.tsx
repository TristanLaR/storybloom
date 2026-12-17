"use client";
import { use, useState } from "react";
import Link from "next/link";
import { useAction, useQuery } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { usd } from "../../../../../convex/lib/pricing";
import { BookLink, Heading, Loading, PageState } from "@/components/storybook/elements";
import { OrderStatusTimeline } from "@/components/order/OrderStatusTimeline";
import s from "@/components/storybook/story.module.css";
import o from "@/components/order/orders.module.css";

import { shippingLabels as methods } from "../../../../../convex/lulu/product";

export default function OrderTrackingPage({ params }: { params: Promise<{ orderId: string }> }) {
  const refresh = useAction(api.lulu.actions.checkOrderStatus);
  const [status, setStatus] = useState("");
  const orderId = use(params).orderId as Id<"orders">;
  const order = useQuery(api.orders.queries.getOrder, { orderId });
  const book = useQuery(api.books.queries.getBook, order ? { bookId: order.bookId } : "skip");
  if (order === undefined) return <Loading>Looking up your order…</Loading>;
  if (!order)
    return (
      <PageState title="We couldn’t find that order">
        <BookLink href="/dashboard">Back to my books</BookLink>
      </PageState>
    );
  const address = order.shippingAddress;
  const charges = [
    ["Books", usd(order.printCost)],
    ["Shipping", usd(order.shippingCost)],
    ["Tax", usd(order.taxAmount)],
    ["Total", usd(order.totalAmount) + " USD"],
  ];
  return (
    <>
      <Heading
        intro={
          "Ordered " +
          new Date(order.createdAt).toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
          })
        }
      >
        Your order
      </Heading>
      <div className={o.order}>
        <section className={s.paper}>
          <h2 className={s.title}>Order status</h2>
          <OrderStatusTimeline
            currentStatus={order.status}
            updatedAt={order.updatedAt}
            trackingNumber={order.trackingNumber}
            trackingUrl={order.trackingUrl}
          />
          {order.luluSandbox && (
            <>
              <button
                className={s.link}
                disabled={status === "Checking…"}
                onClick={async () => {
                  setStatus("Checking…");
                  try {
                    await refresh({ orderId });
                    setStatus("Status checked.");
                  } catch {
                    setStatus("Lulu couldn’t refresh the status. Try again later.");
                  }
                }}
              >
                Refresh sandbox status
              </button>
              <p role="status">{status}</p>
            </>
          )}
        </section>
        <section className={s.paper}>
          <h2 className={s.title}>{book?.title ?? "Your book"}</h2>
          <p>
            {order.quantity} {order.quantity === 1 ? "copy" : "copies"} ·{" "}
            {methods[order.shippingMethod] ?? order.shippingMethod}
          </p>
          {book && (
            <Link className={s.link} href={"/book/" + book._id}>
              Open book
            </Link>
          )}
          <h3>Shipping address</h3>
          <address>
            {address.name}
            <br />
            {address.street1}
            <br />
            {address.street2 && (
              <>
                {address.street2}
                <br />
              </>
            )}
            {address.city}, {address.state} {address.postalCode}
            <br />
            {address.country}
            {address.phone && (
              <>
                <br />
                {address.phone}
              </>
            )}
          </address>
          <dl>
            {charges.map(([label, amount]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{amount}</dd>
              </div>
            ))}
          </dl>
          <p className={o.number}>Order {order._id}</p>
        </section>
      </div>
      <div className={o.links}>
        <Link href="/dashboard" className={s.link}>
          Back to my books
        </Link>
        <a
          className={s.link}
          href={"mailto:support@storybloom.com?subject=" + encodeURIComponent("Order " + order._id)}
        >
          {["pending_payment", "paid"].includes(order.status)
            ? "Get help or request cancellation"
            : "Get order help"}
        </a>
      </div>
    </>
  );
}
