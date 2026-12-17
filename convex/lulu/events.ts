import type { Doc } from "../_generated/dataModel";

type OrderStatus = Doc<"orders">["status"];
const progress: Record<string, Exclude<OrderStatus, "paid" | "pending_payment">> = {
  CREATED: "submitted_to_lulu",
  UNPAID: "submitted_to_lulu",
  PAYMENT_IN_PROGRESS: "submitted_to_lulu",
  PRODUCTION_DELAYED: "submitted_to_lulu",
  PRODUCTION_READY: "submitted_to_lulu",
  IN_PRODUCTION: "printing",
  SHIPPED: "shipped",
  DELIVERED: "delivered",
  CANCELED: "cancelled",
  REJECTED: "cancelled",
};
export function canAdvance(current: OrderStatus, next: OrderStatus) {
  const steps: OrderStatus[] = ["submitted_to_lulu", "printing", "shipped", "delivered"];
  if (!steps.includes(current)) return false;
  if (next === "cancelled") return current === "submitted_to_lulu" || current === "printing";
  return steps.indexOf(next) >= steps.indexOf(current);
}

function object(input: unknown): Record<string, unknown> {
  return input && typeof input === "object" ? (input as Record<string, unknown>) : {};
}

export function jobEvent(input: unknown) {
  const data = object(input),
    status = object(data.status);
  if (
    typeof data.id !== "number" ||
    !Number.isSafeInteger(data.id) ||
    data.id < 1 ||
    typeof data.external_id !== "string" ||
    !data.external_id ||
    typeof status.name !== "string" ||
    !Object.prototype.hasOwnProperty.call(progress, status.name)
  )
    return null;
  const lines = Array.isArray(status.line_item_statuses) ? status.line_item_statuses : [];
  const messages = lines
    .map((line) => object(object(line).messages))
    .find((line) => line.tracking_id);
  const fallback = Array.isArray(data.line_items) ? object(data.line_items[0]) : {};
  const tracking = messages ?? fallback;
  const url = Array.isArray(tracking.tracking_urls) ? tracking.tracking_urls[0] : null;
  return {
    jobId: String(data.id),
    externalId: data.external_id,
    status: progress[status.name],
    trackingNumber: typeof tracking.tracking_id === "string" ? tracking.tracking_id : undefined,
    trackingUrl: typeof url === "string" && /^https:\/\//i.test(url) ? url : undefined,
  };
}

export async function verifyLuluSignature(
  body: ArrayBuffer,
  signature: string | null,
  secret: string,
) {
  if (!signature || !secret) return false;
  let bytes: Uint8Array<ArrayBuffer>;
  if (/^[a-f0-9]{64}$/i.test(signature)) {
    bytes = Uint8Array.from(signature.match(/../g)!, (pair) => parseInt(pair, 16));
  } else if (/^[A-Za-z0-9+/]{43}=$/.test(signature)) {
    bytes = Uint8Array.from(atob(signature), (c) => c.charCodeAt(0));
  } else return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify("HMAC", key, bytes, body);
}
