"use client";

import { Icon } from "@/components/wizard/planner/icons";
import s from "@/components/storybook/story.module.css";
import o from "./orders.module.css";

export type OrderStatus =
  | "pending_payment"
  | "paid"
  | "submitted_to_lulu"
  | "printing"
  | "shipped"
  | "delivered"
  | "cancelled";

interface StatusStep {
  key: OrderStatus;
  label: string;
  description: string;
}

const STATUS_STEPS: StatusStep[] = [
  {
    key: "paid",
    label: "Order placed",
    description: "Your order has been received",
  },
  {
    key: "submitted_to_lulu",
    label: "Processing",
    description: "Your book is being prepared for printing",
  },
  {
    key: "printing",
    label: "Printing",
    description: "Your book is being printed",
  },
  {
    key: "shipped",
    label: "Shipped",
    description: "Your order is on its way",
  },
  {
    key: "delivered",
    label: "Delivered",
    description: "Your order has been delivered",
  },
];

interface OrderStatusTimelineProps {
  currentStatus: OrderStatus;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  updatedAt: number;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getStatusIndex(status: OrderStatus): number {
  if (status === "pending_payment") return -1;
  if (status === "cancelled") return -2;
  return STATUS_STEPS.findIndex((s) => s.key === status);
}

export function OrderStatusTimeline({
  currentStatus,
  trackingNumber,
  trackingUrl,
  updatedAt,
}: OrderStatusTimelineProps) {
  const index = getStatusIndex(currentStatus);
  if (index < 0)
    return (
      <p>
        {currentStatus === "cancelled"
          ? "This order was cancelled."
          : "We’re waiting for payment confirmation."}
      </p>
    );
  return (
    <>
      <ol className={o.trail}>
        {STATUS_STEPS.map(({ key, label, description }, i) => (
          <li key={key} data-done={i < index} aria-current={i === index ? "step" : undefined}>
            <span>{i < index ? <Icon name="check" size={17} /> : i + 1}</span>
            <strong>{label}</strong>
            {i === index && (
              <>
                <p>{description}.</p>
                <time dateTime={new Date(updatedAt).toISOString()}>{formatDate(updatedAt)}</time>
              </>
            )}
          </li>
        ))}
      </ol>
      {trackingNumber && (
        <div className={o.tracking}>
          <p>Tracking number</p>
          <strong>{trackingNumber}</strong>
          {trackingUrl?.startsWith("https://") && (
            <p>
              <a className={s.link} href={trackingUrl} target="_blank" rel="noopener noreferrer">
                Track shipment
              </a>
            </p>
          )}
        </div>
      )}
    </>
  );
}
