// https://api.lulu.com/docs/ — all requests are server-side, against the sandbox only.
import { API_CONFIG, PRICING } from "../lib/config";
import { hardcover, printItem, luluAddress, shippingLevel, type ShippingAddress } from "./product";

export type QuoteInput = { pageCount: number; quantity: number; address: ShippingAddress };
export type JobInput = QuoteInput & {
  orderId: string;
  bookId: string;
  contactEmail: string;
  title: string;
  level: string;
  interiorUrl: string;
  coverUrl: string;
};
type Credentials = { key: string; secret: string };
export function credentials(): Credentials | undefined {
  const key = process.env.LULU_SANDBOX_KEY?.trim(),
    secret = process.env.LULU_SANDBOX_SECRET?.trim();
  return key && secret ? { key, secret } : undefined;
}

export function cents(value: unknown) {
  // Shipping sometimes returns a JSON number despite the decimal-string schema.
  const match =
    (typeof value === "string" || typeof value === "number") &&
    /^(\d{1,9})(?:\.(\d+))?$/.exec(String(value));
  if (!match) throw new Error("Invalid amount in Lulu response.");
  const portion = (match[2] ?? "").padEnd(3, "0");
  return Number(match[1]) * 100 + Number(portion.slice(0, 2)) + Number(portion[2] >= "5");
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Unexpected Lulu response.");
  return value as Record<string, unknown>;
}

export function costBreakdown(raw: unknown, quantity: number) {
  const data = record(raw);
  if (
    !Array.isArray(data.line_item_costs) ||
    data.line_item_costs.length !== 1 ||
    record(data.line_item_costs[0]).quantity !== quantity ||
    typeof data.currency !== "string" ||
    !/^[A-Z]{3}$/.test(data.currency)
  )
    throw new Error("Invalid quote.");
  const printing = cents(record(data.line_item_costs[0]).total_cost_excl_tax);
  const shipping = cents(record(data.shipping_cost).total_cost_excl_tax);
  const tax = cents(data.total_tax),
    total = cents(data.total_cost_incl_tax);
  const net = cents(data.total_cost_excl_tax);
  // fulfillment_cost is also included in fees. Reconcile against Lulu's total once.
  const fees = net - printing - shipping;
  if (fees < 0 || Math.abs(net + tax - total) > 1) throw new Error("Inconsistent quote.");
  const address = data.shipping_address ? record(data.shipping_address) : {};
  const warnings = address.warnings;
  return {
    printing,
    shipping,
    fees,
    tax,
    total,
    currency: data.currency,
    addressWarning:
      !!address.suggested_address || (Array.isArray(warnings) ? warnings.length > 0 : !!warnings),
  };
}

function isoDate(value: unknown) {
  return typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value))
    ? value
    : null;
}

export function shippingOptions(raw: unknown) {
  if (!Array.isArray(raw)) throw new Error("Invalid shipping options.");
  return raw
    .filter((item) => record(item).is_active !== false)
    .map((item) => {
      const option = record(item);
      const level = shippingLevel(String(option.level));
      if (option.currency && option.currency !== "USD")
        throw new Error("Unexpected shipping currency.");
      return {
        level,
        shipping: option.cost_excl_tax == null ? null : cents(option.cost_excl_tax),
        min: isoDate(option.min_delivery_date),
        max: isoDate(option.max_delivery_date),
        tracked: option.traceable === true,
      };
    })
    .sort((a, b) => (a.shipping ?? Infinity) - (b.shipping ?? Infinity));
}

function positiveId(id: unknown) {
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1)
    throw new Error("Invalid Lulu ID.");
  return id;
}

function pdfUrl(value: string) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    !url.pathname.startsWith("/api/storage/")
  )
    throw new Error("Lulu needs a publicly accessible HTTPS PDF.");
  return url.href;
}

export function printJob(input: JobInput) {
  const {
    orderId,
    bookId,
    title,
    level,
    contactEmail,
    coverUrl,
    interiorUrl,
    quantity,
    pageCount,
    address,
  } = input;
  printItem(pageCount, quantity);
  if (!contactEmail || !orderId || !bookId || !title) throw new Error("Incomplete print job.");
  return {
    contact_email: contactEmail,
    external_id: orderId,
    shipping_level: shippingLevel(level),
    shipping_address: luluAddress(address),
    line_items: [
      {
        title,
        external_id: bookId,
        quantity,
        printable_normalization: {
          pod_package_id: hardcover.id,
          cover: { source_url: pdfUrl(coverUrl) },
          interior: { source_url: pdfUrl(interiorUrl) },
        },
      },
    ],
  };
}

export type ValidationKind = "interior" | "cover";
function validationResult(raw: unknown) {
  const value = record(raw);
  const status = String(value.status ?? "PENDING");
  if (
    !["PENDING", "VALIDATING", "VALIDATED", "NORMALIZING", "NORMALIZED", "ERROR"].includes(status)
  )
    throw new Error("Unknown validation state.");
  const packages = value.valid_pod_package_ids;
  return {
    id: positiveId(value.id),
    status,
    pageCount: typeof value.page_count === "number" ? value.page_count : null,
    incompatible:
      Array.isArray(packages) && packages.length > 0 && !packages.includes(hardcover.id),
    errors: Array.isArray(value.errors)
      ? value.errors.filter((x): x is string => typeof x === "string")
      : [],
  };
}

export class LuluApiClient {
  private token?: { value: string; until: number };
  constructor(
    private keys = credentials(),
    private send: typeof fetch = fetch,
  ) {}

  private async fetchJson(path: string, init: RequestInit) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await this.send(API_CONFIG.lulu.sandboxUrl + path, {
        ...init,
        redirect: "error",
        signal: controller.signal,
      });
      // Never log credentials, provider error bodies, addresses or storage URLs.
      if (!response.ok) throw new Error("Lulu request failed (" + response.status + ").");
      return (await response.json()) as unknown;
    } finally {
      clearTimeout(timer);
    }
  }

  private async bearer() {
    if (!this.keys) throw new Error("Lulu sandbox credentials are missing.");
    if (this.token && this.token.until > Date.now()) return this.token.value;
    const basic = Buffer.from(this.keys.key + ":" + this.keys.secret, "utf8").toString("base64");
    const result = record(
      await this.fetchJson("/auth/realms/glasstree/protocol/openid-connect/token", {
        method: "POST",
        headers: {
          Authorization: "Basic " + basic,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "grant_type=client_credentials",
      }),
    );
    if (typeof result.access_token !== "string" || !result.access_token)
      throw new Error("Missing Lulu access token.");
    this.token = {
      value: result.access_token,
      until: Date.now() + (Number(result.expires_in ?? 60) - 20) * 1000,
    };
    return this.token.value;
  }

  private async request(path: string, body?: unknown) {
    const auth: Record<string, string> =
      path === "/shipping-options/" && !this.keys
        ? {}
        : { Authorization: "Bearer " + (await this.bearer()) };
    return this.fetchJson(path, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...auth },
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async shipping({ address, pageCount, quantity }: QuoteInput) {
    const { country, state, city, postalCode } = address;
    return shippingOptions(
      await this.request("/shipping-options/", {
        currency: "USD",
        line_items: [printItem(pageCount, quantity)],
        shipping_address: { country, state: state || undefined, city, postcode: postalCode },
      }),
    );
  }

  async quote({ address, pageCount, quantity }: QuoteInput, level: string) {
    return costBreakdown(
      await this.request("/print-job-cost-calculations/", {
        shipping_option: shippingLevel(level),
        shipping_address: luluAddress(address),
        line_items: [printItem(pageCount, quantity)],
      }),
      quantity,
    );
  }

  async dimensions(pageCount: number) {
    printItem(pageCount, 1);
    const data = record(
      await this.request("/cover-dimensions/", {
        pod_package_id: hardcover.id,
        interior_page_count: pageCount,
        unit: "pt",
      }),
    );
    const width = Number(data.width),
      height = Number(data.height);
    if (data.unit !== "pt" || !(width > 1224 && width < 1650 && height > 612 && height < 810))
      throw new Error("Invalid case wrap dimensions.");
    return { width, height };
  }

  async validate(kind: ValidationKind, url: string, pageCount: number) {
    printItem(pageCount, 1);
    const result = validationResult(
      await this.request("/validate-" + kind + "/", {
        source_url: pdfUrl(url),
        pod_package_id: hardcover.id,
        ...(kind === "cover" && { interior_page_count: pageCount }),
      }),
    );
    return result;
  }
  async validationStatus(kind: ValidationKind, id: number) {
    const result = validationResult(
      await this.request("/validate-" + kind + "/" + positiveId(id) + "/"),
    );
    if (result.id !== id) throw new Error("Unexpected validation result.");
    return result;
  }
  async status(id: number) {
    const job = record(await this.request("/print-jobs/" + positiveId(id) + "/"));
    if (job.id !== id) throw new Error("Unexpected print job.");
    return job;
  }

  // A separate gate from authentication. Configuring quotes never enables submission.
  async submit(input: JobInput) {
    if (!PRICING.hardcover.checkoutEnabled || process.env.LULU_ALLOW_SANDBOX_ORDERS !== "true")
      throw new Error("Print orders are disabled.");
    const result = record(await this.request("/print-jobs/", printJob(input)));
    if (result.external_id !== input.orderId) throw new Error("Unexpected order reference.");
    return positiveId(result.id);
  }
}

// Both endpoints validate without creating a print job. Poll the same IDs
// until Lulu finishes, with a bounded wait inside the Convex action.
export async function checkFile(
  client: LuluApiClient,
  kind: ValidationKind,
  url: string,
  pages: number,
  wait: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 2000)),
) {
  let validation = await client.validate(kind, url, pages);
  for (let attempt = 0; attempt <= 20; attempt++) {
    if (validation.status === "ERROR" || validation.errors.length || validation.incompatible)
      return "invalid";
    if (
      validation.status === "NORMALIZED" ||
      (kind === "interior" && validation.status === "VALIDATED")
    ) {
      return kind === "interior" && validation.pageCount !== pages ? "wrongCount" : "passed";
    }
    if (attempt === 20) break;
    await wait();
    validation = await client.validationStatus(kind, validation.id);
  }
  return "timeout";
}
