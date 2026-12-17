import { maxSceneText } from "../convex/lib/bookLayout";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { PDFDocument, PDFName } from "pdf-lib";
import sharp from "sharp";
import { hardcover, printEstimate, printItem, testAddress } from "../convex/lulu/product";
import {
  checkFile,
  cents,
  costBreakdown,
  printJob,
  LuluApiClient,
  shippingOptions,
} from "../convex/lulu/client";
import { canAdvance, jobEvent, verifyLuluSignature } from "../convex/lulu/events";
import { dedicationSheet, interiorPdf, wrapPdf } from "../convex/pdf/print";
import {
  submitPrintOrder,
  calculateShippingOptions,
  checkPrintFiles,
  checkOrderStatus,
} from "../convex/lulu/actions";
import { applyLuluStatus, claimLuluSubmission, createOrder } from "../convex/orders/mutations";
import { createPrintOrderPaymentIntent } from "../convex/payments/actions";
import { savePrintProof } from "../convex/books/internalMutations";

const input = { quantity: 1, address: testAddress(0), pageCount: 24 };
const job = {
  ...input,
  bookId: "book",
  orderId: "order",
  title: "Test",
  level: "MAIL",
  contactEmail: "test@example.invalid",
  coverUrl: "https://preview.convex.cloud/api/storage/cover",
  interiorUrl: "https://preview.convex.cloud/api/storage/inside",
};
const cost = {
  currency: "USD",
  line_item_costs: [{ quantity: 1, total_cost_excl_tax: "16.14" }],
  fulfillment_cost: { total_cost_excl_tax: "0.75" },
  fees: [{ sku: "FULFILLMENT_FEE", total_cost_excl_tax: "0.75" }],
  shipping_cost: { total_cost_excl_tax: "5.50" },
  total_tax: "1.34",
  total_cost_excl_tax: "22.39",
  total_cost_incl_tax: "23.73",
};
const keys = { key: "client", secret: "secret" };
const json = (body) => new Response(JSON.stringify(body));

test("square matte case wrap uses Lulu's published SKU, exact rates and real page count", () => {
  assert.deepEqual(printItem(24, 1), {
    pod_package_id: "0850X0850.FC.PRE.CW.080CW444.MXX",
    page_count: 24,
    quantity: 1,
  });
  assert.equal(printEstimate(24, 1), 1614);
  assert.equal(printEstimate(24, 2), 3227);
  for (const pair of [
    [23, 1],
    [801, 1],
    [24, 0],
    [24, 1.5],
    [24, 11],
  ])
    assert.throws(() => printItem(...pair));
  assert.throws(() => testAddress(-1));
});

test("sandbox shipping lookup needs no secret and omits personal data and artwork", async () => {
  const client = new LuluApiClient(null, async (url, options) => {
    assert.equal(url, "https://api.sandbox.lulu.com/shipping-options/");
    assert.equal(options.headers.Authorization, undefined);
    const data = JSON.parse(options.body);
    assert.deepEqual(data.shipping_address, {
      country: "US",
      state: "DC",
      city: "Washington",
      postcode: "20540",
    });
    assert.deepEqual(data.line_items, [printItem(24, 1)]);
    return json([
      { level: "EXPEDITED", cost_excl_tax: 20.74, currency: "USD" },
      { level: "MAIL", cost_excl_tax: "6.99", traceable: true },
      { level: "EXPRESS", is_active: false },
    ]);
  });
  const options = await client.shipping(input);
  assert.deepEqual(
    options.map((o) => o.shipping),
    [699, 2074],
  );
  assert.equal(options[0].tracked, true);
  assert.equal(shippingOptions([{ level: "MAIL", cost_excl_tax: null }])[0].shipping, null);
  assert.throws(() => shippingOptions([{ level: "INVALID" }]));
});

test("authenticated quotes use OAuth and reconcile taxes and fees without double-counting fulfillment", async () => {
  let auth = 0;
  const client = new LuluApiClient(keys, async (url, options) => {
    assert.equal(options.redirect, "error");
    assert.ok(url.startsWith("https://api.sandbox.lulu.com/"));
    const { pathname } = new URL(url);
    if (pathname === "/auth/realms/glasstree/protocol/openid-connect/token") {
      auth++;
      assert.equal(
        options.headers.Authorization,
        "Basic " + Buffer.from("client:secret").toString("base64"),
      );
      assert.equal(options.body, "grant_type=client_credentials");
      return json({ access_token: "example", expires_in: 90 });
    }
    assert.equal(options.headers.Authorization, "Bearer example");
    const data = JSON.parse(options.body);
    if (pathname === "/cover-dimensions/") {
      assert.deepEqual(data, { pod_package_id: hardcover.id, interior_page_count: 24, unit: "pt" });
      return json({ width: "1343.2", height: "720", unit: "pt" });
    }
    assert.equal(pathname, "/print-job-cost-calculations/");
    assert.equal(data.shipping_address.postcode, "20540");
    assert.equal(data.shipping_address.country_code, "US");
    assert.equal(data.shipping_option, "MAIL");
    assert.equal(data.line_items[0].page_count, 24);
    return json(cost);
  });
  assert.deepEqual(await client.quote(input, "MAIL"), {
    printing: 1614,
    shipping: 550,
    tax: 134,
    fees: 75,
    total: 2373,
    currency: "USD",
    addressWarning: false,
  });
  assert.deepEqual(await client.dimensions(24), { width: 1343.2, height: 720 });
  assert.equal(auth, 1);
  assert.equal(
    costBreakdown({ ...cost, shipping_address: { warnings: [{ code: "REPLACED" }] } }, 1)
      .addressWarning,
    true,
  );
  assert.throws(() => costBreakdown({ ...cost, total_cost_incl_tax: "17.95" }, 1));
  assert.equal(cents("2.675"), 268);
  for (const value of ["1.23 USD", -5, Infinity, "", {}, null]) assert.throws(() => cents(value));
});

test("the file check polls a specific validation and never creates a print job", async () => {
  const calls = [];
  const client = new LuluApiClient(keys, async (url, init) => {
    const path = new URL(url).pathname;
    if (path.startsWith("/auth/")) return json({ access_token: "token" });
    calls.push(path);
    if (path === "/validate-cover/") {
      assert.equal(JSON.parse(init.body).interior_page_count, 24);
      return json({ id: 42, status: "NORMALIZING" });
    }
    if (path === "/validate-cover/42/") return json({ id: 42, status: "NORMALIZED" });
    if (path === "/validate-interior/")
      return json({ id: 34, status: "VALIDATED", page_count: 23 });
    assert.fail("Unexpected request");
  });
  assert.equal(await checkFile(client, "cover", job.coverUrl, 24, async () => {}), "passed");
  assert.equal(await checkFile(client, "interior", job.interiorUrl, 24), "wrongCount");
  assert.deepEqual(calls, ["/validate-cover/", "/validate-cover/42/", "/validate-interior/"]);
  await assert.rejects(client.validate("cover", "http://127.0.0.1:3240/api/storage/a", 24));
  const failing = { validate: async () => ({ id: 4, status: "ERROR", errors: ["invalid"] }) };
  assert.equal(await checkFile(failing, "cover", job.coverUrl, 24), "invalid");
  const incompatible = {
    validate: async () => ({
      id: 5,
      status: "VALIDATED",
      errors: [],
      pageCount: 24,
      incompatible: true,
    }),
  };
  assert.equal(await checkFile(incompatible, "interior", job.interiorUrl, 24), "invalid");
});

test("submission fails closed before any I/O at all layers, preview can't look up foreign books or jobs", async () => {
  let sent = false;
  const client = new LuluApiClient(keys, async () => {
    sent = true;
    throw new Error("network");
  });
  await assert.rejects(client.submit(job), /disabled/);
  assert.equal(sent, false);
  await assert.rejects(submitPrintOrder._handler({}, { orderId: "test" }), /disabled/);
  await assert.rejects(claimLuluSubmission._handler({}, {}), /disabled/);
  await assert.rejects(createOrder._handler({}, {}), /not open/);
  await assert.rejects(createPrintOrderPaymentIntent._handler({}, {}), /not open/);
  const denied = { runQuery: async () => null };
  for (const action of [calculateShippingOptions, checkPrintFiles, checkOrderStatus])
    await assert.rejects(action._handler(denied, {}));
  const payload = printJob(job);
  assert.equal(payload.line_items[0].printable_normalization.cover.source_url, job.coverUrl);
  assert.equal(payload.line_items[0].printable_normalization.pod_package_id, hardcover.id);
  assert.equal(payload.external_id, "order");
  assert.throws(() => printJob({ ...job, level: "INVALID" }));
});

test("raw webhook authentication, tracking, sandbox isolation and monotonic updates", async () => {
  const data = {
    id: 42,
    external_id: "order",
    status: {
      name: "SHIPPED",
      line_item_statuses: [
        { messages: { tracking_id: "ABC", tracking_urls: ["https://example.invalid/track"] } },
      ],
    },
  };
  const raw = new TextEncoder().encode(
    JSON.stringify({ topic: "PRINT_JOB_STATUS_CHANGED", data }),
  ).buffer;
  const signature = createHmac("sha256", "secret").update(new Uint8Array(raw)).digest("hex");
  assert.ok(await verifyLuluSignature(raw, signature, "secret"));
  assert.ok(
    await verifyLuluSignature(raw, Buffer.from(signature, "hex").toString("base64"), "secret"),
  );
  assert.equal(await verifyLuluSignature(raw, "invalid", "secret"), false);
  assert.equal(await verifyLuluSignature(raw, signature, "other"), false);
  assert.equal(await verifyLuluSignature(raw.slice(1), signature, "secret"), false);
  assert.equal(await verifyLuluSignature(raw, null, "secret"), false);
  const event = jobEvent(data);
  assert.equal(event.trackingNumber, "ABC");
  assert.equal(event.trackingUrl, "https://example.invalid/track");
  assert.equal(event.status, "shipped");
  assert.equal(jobEvent({ ...data, status: { name: "unknown" } }), null);
  assert.ok(!canAdvance("shipped", "printing"));
  assert.ok(!canAdvance("cancelled", "shipped"));
  assert.ok(!canAdvance("delivered", "cancelled"));
  const order = { _id: "order", status: "printing", luluOrderId: "42" };
  const ctx = {
    db: {
      normalizeId: (_, id) => id,
      get: async () => order,
      patch: async (_, patch) => Object.assign(order, patch),
    },
  };
  assert.equal(await applyLuluStatus._handler(ctx, event), false);
  order.luluSandbox = true;
  assert.equal(await applyLuluStatus._handler(ctx, { ...event, jobId: "41" }), false);
  assert.equal(await applyLuluStatus._handler(ctx, event), true);
  assert.equal(await applyLuluStatus._handler(ctx, event), false);
  assert.equal(order.status, "shipped");
});

test("only save the proof pair if the original book and every page are unchanged", async () => {
  const args = {
    bookId: "book",
    coverPdfId: "cover",
    interiorPdfId: "interior",
    printProof: {
      bookUpdated: 12,
      pages: [4, 5],
      lowResolution: false,
      width: 1343.2,
      height: 720,
    },
  };
  const book = { updatedAt: 12 };
  const pages = [{ updatedAt: 4 }, { updatedAt: 6 }];
  const updates = [];
  const ctx = {
    db: {
      get: async () => book,
      query: () => ({ withIndex: () => ({ collect: async () => pages }) }),
      patch: async (id, patch) => updates.push({ id, patch }),
    },
  };
  assert.equal(await savePrintProof._handler(ctx, args), false);
  pages[1].updatedAt = 5;
  book.updatedAt = 13;
  assert.equal(await savePrintProof._handler(ctx, args), false);
  assert.equal(updates.length, 0);
  book.updatedAt = 12;
  assert.equal(await savePrintProof._handler(ctx, args), true);
  assert.deepEqual(updates, [
    {
      id: "book",
      patch: { coverPdfId: "cover", interiorPdfId: "interior", printProof: args.printProof },
    },
  ]);
});

test("print proof has 24 flattened square pages and a separate one-page wrap at Lulu’s dimensions", async () => {
  const image = await sharp({
    create: { width: 200, height: 200, channels: 3, background: "#86bc93" },
  })
    .jpeg()
    .toBuffer();
  const read = async () => image;
  const pages = Array.from({ length: 24 }, (_, i) => ({
    imageId: "picture",
    pageNumber: i + 1,
    pageType: i === 0 ? "title" : "story",
    textContent: i === 0 ? "Zoë & Bunny’s <Trip>" : i === 1 ? "And so we go." : "",
    textPosition: "top",
    layers: i === 1 ? [{ imageId: "small", scale: 0.4, x: -0.48, y: 0 }] : [],
  }));
  const interior = await interiorPdf(pages, read);
  assert.ok(interior.lowResolution);
  const pdf = await PDFDocument.load(interior.bytes);
  assert.equal(pdf.getPageCount(), 24);
  assert.deepEqual(pdf.getPage(0).getSize(), { width: 630, height: 630 });
  assert.deepEqual(pdf.getPage(0).getTrimBox(), { x: 9, y: 9, width: 612, height: 612 });
  const shape = { width: 1343.2, height: 720 };
  const cover = await wrapPdf(
    { title: job.title, authorName: "Piper", coverImageId: "front" },
    shape,
    read,
  );
  const wrap = await PDFDocument.load(cover.bytes);
  assert.equal(wrap.getPageCount(), 1);
  assert.deepEqual(wrap.getPage(0).getSize(), shape);
  for (const sheet of [wrap.getPage(0), pdf.getPage(0)]) {
    const resources = sheet.node.Resources();
    assert.equal(resources.lookup(PDFName.of("Font"))?.keys().length ?? 0, 0);
    assert.equal(resources.lookup(PDFName.of("XObject")).keys().length, 1);
  }
});

test("facing-page print proof needs only eleven interiors and warns about the original preview resolution", async () => {
  const art = (side) =>
    sharp({ create: { width: side, height: side, channels: 3, background: "#65968d" } })
      .jpeg()
      .toBuffer();
  const scene = await art(2625);
  const preview = await art(1024);
  const pages = Array.from({ length: 24 }, (_, i) => ({
    pageNumber: i + 1,
    pageType: i === 0 ? "title" : i === 23 ? "dedication" : "story",
    imageId: i % 2 && i < 23 ? "art-" + i : undefined,
    textContent: i === 0 ? "A Day for Mira" : i === 23 ? "" : i % 2 ? "" : "One more hop.",
    textPosition: "middle",
  }));
  const loaded = [];
  const read = async (id) => {
    assert.ok(id);
    loaded.push(id);
    return id === "preview" ? preview : scene;
  };
  pages[4].textContent = "W".repeat(maxSceneText);
  pages[6].textContent = "Hop!\n".repeat(60).trim();
  const interior = await interiorPdf(pages, read, true);
  assert.equal(interior.lowResolution, false);
  assert.equal((await PDFDocument.load(interior.bytes)).getPageCount(), 24);
  assert.deepEqual(
    loaded,
    Array.from({ length: 11 }, (_, i) => "art-" + (2 * i + 1)),
  );
  const cover = await wrapPdf(
    {
      title: "A Day for Mira",
      coverByline: "For Mira",
      coverImageId: "preview",
      previewCoverId: "preview",
    },
    { width: 1343.2, height: 720 },
    read,
  );
  assert.equal(loaded.at(-1), "preview");
  assert.equal(cover.lowResolution, true);
  pages[1].imageId = undefined;
  await assert.rejects(interiorPdf(pages, read, true), /Finish the illustrations/);
});

test("the shared dedication page keeps the credit at the foot with or without a note", async () => {
  const blank = await dedicationSheet("");
  const note = await dedicationSheet("For Zoë & Léon,\nwith love.");
  const crop = async (sheet, top) => {
    const image = sharp(sheet);
    const { width, height } = await image.metadata();
    const { channels } = await image
      .extract({ left: 0, top: Math.floor(height * top), width, height: Math.floor(height * 0.2) })
      .png()
      .toBuffer()
      .then((pixels) => sharp(pixels).stats());
    return channels[0].min;
  };
  assert.ok((await crop(blank, 0.4)) > 240);
  assert.ok((await crop(note, 0.4)) < 80);
  for (const sheet of [blank, note]) assert.ok((await crop(sheet, 0.8)) < 80);
});
