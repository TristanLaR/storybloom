import { editorDraft, maxSceneText } from "../convex/lib/bookLayout";
import { passageLayouts, wrapText } from "../convex/pdf/text";
import { saveArtNotes } from "../convex/characters/mutations";
import { illustrationStatus } from "../convex/books/queries";
import { getFunctionName } from "convex/server";
import sharp from "sharp";
import { generateStory } from "../convex/ai/actions";
import { checkArtwork } from "../convex/ai/artReview";
import { renderNext, regeneratePageImage, reviewArtwork } from "../convex/books/actions";
import { renderContext } from "../convex/books/internalQueries";
import { review } from "./story-fixtures.mjs";
import {
  beginStoryReview,
  claimArtReview,
  finishArtReview,
  saveStory,
  saveArtwork,
  failRender,
} from "../convex/books/internalMutations";
import { moveLayer, reorderPages, saveManuscript, updatePageText } from "../convex/pages/mutations";
import { test } from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import { PDFDocument, PDFName } from "pdf-lib";
import { PRICING, hardcoverEstimate, usd } from "../convex/lib/pricing";
import { renderAccess, getRenderAccess, getRenderEntitlement } from "../convex/lib/renderAccess";
import { layerPlacement } from "../convex/lib/placement";
import { createBookWithCharacters } from "../convex/books/mutations";
import {
  buildImageRequest,
  renderIllustration,
  getReferences,
  getDetailReferences,
} from "../convex/ai/illustrations";
import { processWebhookEvent } from "../convex/payments/actions";
import { updatePaymentStatus } from "../convex/payments/mutations";
import { generateInteriorPdf } from "../convex/pdf/actions";
import { reserveRender } from "../convex/lib/renderQueue";
import { artDirection, styles } from "../convex/lib/storyOptions";
import { ART_STYLES } from "../convex/lib/config";

process.env.OPENAI_API_KEY = "offline-test";
process.env.STRIPE_SECRET_KEY = "sk_test_offline";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_offline";
delete process.env.STORYBLOOM_TESTER_ID;

const book = { _id: "book", userId: "owner", title: "The Fox" };
const paid = {
  _id: "payment",
  bookId: book._id,
  userId: book.userId,
  amount: 1499,
  live: true,
  status: "succeeded",
  type: "generation",
  stripePaymentIntentId: "pi_example",
};
const source = new Blob(["source"], { type: "image/png" });
const illustration = {
  operation: "illustrate",
  prompt: "A fox in a field",
  style: "watercolor",
  size: "1K",
  characters: [],
};

test("the free sample has no render access and paid prices stay in cents", () => {
  assert.deepEqual(renderAccess(book, []), { size: null, revisions: 0 });
  assert.equal(usd(PRICING.generation), "$14.99");
  assert.equal(usd(PRICING.regeneration), "$0.99");
  assert.equal(hardcoverEstimate, "$39.99–$49.99");
  assert.equal(PRICING.hardcover.checkoutEnabled, false);
});

test("only a settled live payment for this user and book grants high resolution", () => {
  for (const overrides of [
    { status: "pending" },
    { status: "failed" },
    { status: "refunded" },
    { live: undefined },
    { userId: "someone" },
    { bookId: "other" },
    { amount: 499 },
    { type: "print_order" },
  ])
    assert.equal(renderAccess(book, [{ ...paid, ...overrides }]).size, null);
  assert.equal(renderAccess(book, [], "other").size, null);
  assert.equal(renderAccess(book, [], book.userId).size, "1K");
  assert.equal(renderAccess(book, [{ ...paid, live: false }]).size, "1K");
  assert.deepEqual(renderAccess(book, [paid], book.userId), { size: "high", revisions: 5 });
  const extra = { ...paid, type: "regeneration", amount: 99 };
  assert.equal(
    renderAccess(book, [paid, extra, { ...extra, live: false }, { ...extra, amount: 100 }])
      .revisions,
    6,
  );
});

function context(payment = { ...paid }) {
  const books = [{ ...book }];
  const payments = [payment];
  const generationJobs = [];
  const tables = {
    books,
    payments,
    generationJobs,
    creations: [],
    pages: [],
    characters: [],
    users: [{ _id: "owner" }, { _id: "other" }],
  };
  const scheduled = [];
  const find = (id) =>
    Object.values(tables)
      .flat()
      .find((doc) => doc._id === id);
  const db = {
    get: find,
    patch(id, changes) {
      Object.assign(find(id), changes);
    },
    insert(name, data) {
      const _id = name + tables[name].length;
      tables[name].unshift({ _id, ...data });
      return _id;
    },
    query(name) {
      return {
        withIndex() {
          return this;
        },
        order() {
          return this;
        },
        collect: () => (name === "pages" ? [...tables.pages].reverse() : tables[name]),
        first: () => tables[name][0],
      };
    },
  };
  const ctx = {
    db,
    scheduler: { runAfter: (delay, ref, args) => scheduled.push({ delay, ref, args }) },
  };
  return { ctx, scheduled, jobs: generationJobs, payment, storedBook: books[0] };
}

test("tier checks skip job history while revision checks still count it", async () => {
  const { ctx, storedBook, jobs, payment } = context();
  const queries = [];
  const query = ctx.db.query.bind(ctx.db);
  ctx.db.query = (name) => {
    queries.push(name);
    return query(name);
  };
  jobs.push({ type: "illustration", size: "4K", status: "complete" });
  assert.deepEqual(await getRenderEntitlement(ctx, storedBook), { size: "high", revisions: 5 });
  assert.deepEqual(queries, ["payments"]);
  queries.length = 0;
  assert.deepEqual(await getRenderAccess(ctx, storedBook), {
    size: "high",
    remaining: 4,
    job: jobs[0],
  });
  assert.deepEqual(queries, ["payments", "generationJobs"]);
  payment.status = "refunded";
  assert.equal((await getRenderEntitlement(ctx, storedBook)).size, null);
});

test("Stripe signature, exact amount, replay, mode and refund are enforced before scheduling", async () => {
  for (const live of [false, true]) {
    const { ctx, scheduled, jobs, payment } = context({
      ...paid,
      status: "pending",
      live: undefined,
    });
    const action = { runMutation: (_, args) => updatePaymentStatus._handler(ctx, args) };
    const sign = (overrides = {}) => {
      const payload = JSON.stringify({
        type: "payment_intent.succeeded",
        data: {
          object: {
            id: "pi_example",
            livemode: live,
            amount_received: 1499,
            currency: "usd",
            metadata: {},
            ...overrides,
          },
        },
      });
      return {
        payload,
        signature: Stripe.webhooks.generateTestHeaderString({
          payload,
          secret: process.env.STRIPE_WEBHOOK_SECRET,
        }),
      };
    };
    const webhook = (event) => processWebhookEvent._handler(action, event);
    await assert.rejects(webhook({ ...sign(), signature: "invalid" }));
    await assert.rejects(webhook(sign({ currency: "cad" })));
    await assert.rejects(webhook(sign({ amount_received: 499 })));
    assert.equal(scheduled.length, 0);
    await webhook(sign());
    await webhook(sign());
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].size, live ? "high" : "1K");
    assert.equal(scheduled.filter((s) => !s.delay).length, 1);
    await updatePaymentStatus._handler(ctx, {
      stripePaymentIntentId: "pi_example",
      status: "refunded",
    });
    await webhook(sign());
    assert.equal(renderAccess(book, [payment]).size, null);
  }
});

test("concurrent revisions reserve a credit, failures release it and test jobs do not count against paid books", async () => {
  const { ctx, jobs, storedBook } = context();
  Object.assign(storedBook, { coverSize: "4K", coverImageId: "cover" });
  jobs.push(
    { type: "story", status: "completed", size: "4K" },
    { type: "cover", status: "completed", size: "1K" },
  );
  await reserveRender(ctx, storedBook, "cover");
  await assert.rejects(reserveRender(ctx, storedBook, "cover"), /in progress/);
  assert.equal((await getRenderAccess(ctx, storedBook)).remaining, 4);
  jobs[0].status = "failed";
  assert.equal((await getRenderAccess(ctx, storedBook)).remaining, 5);
  for (let i = 0; i < 5; i++) {
    await reserveRender(ctx, storedBook, "cover");
    jobs[0].status = "completed";
  }
  await assert.rejects(reserveRender(ctx, storedBook, "cover"), /No illustration revisions/);
});

const storyInput = {
  title: "Mira and the Fox",
  mood: "gentle",
  theme: "Friendship",
  artStyle: "watercolor",
  setting: { primary: "Meadow" },
  characters: [{ name: "Mira", role: "main", description: "red coat" }],
};

function storyPayload() {
  return {
    coverPrompt: "Mira and the fox under an oak",
    closingText: "And they were friends.",
    spreads: Array.from({ length: 11 }, (_, i) => ({
      imagePrompt: "Mira watches a fox take step " + (i + 1) + " in the meadow",
      leftText: i % 2 ? "" : i ? "Mira takes step " + i : "Hello fox!",
      rightText: i % 2 ? "Hello Mira!" : "",
      leftPosition: "top",
      rightPosition: "bottom",
    })),
  };
}

function storyResponse(story) {
  return {
    status: "completed",
    output: [
      { type: "reasoning" },
      { type: "message", content: [{ type: "output_text", text: JSON.stringify(story) }] },
    ],
  };
}

test("the Responses API writes eleven structured spreads with editable text and fixed page numbers", async (t) => {
  let response = storyResponse(storyPayload());
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    return Response.json(
      requests.at(-1).body.text.format.name === "picture_book_review"
        ? storyResponse(review(storyPayload()))
        : response,
    );
  });
  const generate = () => generateStory._handler({}, storyInput);
  const story = await generate();
  const { url, headers, body } = requests[0];
  assert.equal(url, "https://api.openai.com/v1/responses");
  assert.equal(headers.get("authorization"), "Bearer offline-test");
  assert.equal(body.model, "gpt-6.2-sol");
  assert.deepEqual(body.reasoning, { effort: "medium" });
  assert.equal(body.max_output_tokens, 8192);
  assert.equal(body.store, false);
  assert.equal(JSON.parse(body.input).title, storyInput.title);
  assert.equal(body.text.format.strict, true);
  assert.equal(body.text.format.schema.properties.spreads.minItems, 11);
  assert.equal(story.pages.length, 24);
  assert.equal(story.pages[0].textContent, storyInput.title);
  assert.equal(story.pages[23].pageType, "back_cover");
  assert.ok(story.pages.every((p, i) => p.pageNumber === i + 1));
  assert.equal(story.pages[1].textContent, "Hello fox!");
  assert.equal(story.pages[2].textContent, "");
  for (const bad of [
    { status: "incomplete" },
    { status: "completed", output: [{ type: "message", content: [{ type: "refusal" }] }] },
    storyResponse({ ...storyPayload(), spreads: [] }),
    storyResponse({ ...storyPayload(), closingText: "x".repeat(500) }),
  ]) {
    response = bad;
    await assert.rejects(generate(), /OpenAI/);
  }
});

test("opt-in usage logs contain token counts and exclude book details and images", async (t) => {
  const previous = process.env.DEBUG;
  t.after(() => {
    if (previous === undefined) delete process.env.DEBUG;
    else process.env.DEBUG = previous;
  });
  const logs = [];
  t.mock.method(console, "info", (...args) => logs.push(args));
  const story = storyResponse(storyPayload());
  story.usage = {
    input_tokens: 1000,
    output_tokens: 3000,
    output_tokens_details: { reasoning_tokens: 500 },
  };
  const image = await fixture(1024, 1024, "jpeg");
  image.usage = {
    input_tokens: 2300,
    input_tokens_details: { image_tokens: 2000, text_tokens: 300 },
    output_tokens: 1449,
    extra: "private content",
  };
  t.mock.method(globalThis, "fetch", async (url, opts) =>
    Response.json(
      url.endsWith("responses")
        ? JSON.parse(opts.body).text.format.name === "picture_book_review"
          ? storyResponse(review(storyPayload()))
          : story
        : image,
    ),
  );
  process.env.DEBUG = "false";
  await generateStory._handler({}, storyInput);
  assert.equal(logs.length, 0);
  process.env.DEBUG = "true";
  await generateStory._handler({}, storyInput);
  await renderIllustration({ ...illustration, operation: "edit", source });
  assert.deepEqual(logs, [
    [
      "OpenAI token usage",
      {
        model: "gpt-6.2-sol",
        endpoint: "responses",
        tokens: { input: 1000, output: 3000, reasoning: 500 },
      },
    ],
    [
      "OpenAI token usage",
      {
        model: "gpt-image-2.6-flare",
        endpoint: "images/edits",
        tokens: { input: 2300, inputText: 300, inputImages: 2000, output: 1449 },
      },
    ],
  ]);
});

test("a missing key blocks both generation and revisions before queuing or spending", async () => {
  const { ctx, storedBook, jobs } = context();
  delete process.env.OPENAI_API_KEY;
  try {
    await assert.rejects(reserveRender(ctx, storedBook, "story"), /configured/);
    await assert.rejects(reserveRender(ctx, storedBook, "cover"), /configured/);
    await assert.rejects(renderIllustration(illustration), /OPENAI_API_KEY/);
    assert.equal(jobs.length, 0);
  } finally {
    process.env.OPENAI_API_KEY = "offline-test";
  }
});

test("every medium keeps the same cartoon design with and without photo references", () => {
  for (const style of [...styles, ...ART_STYLES]) {
    const textOnly = buildImageRequest({ ...illustration, style }).body.prompt;
    const withPhoto = buildImageRequest({
      ...illustration,
      style,
      characters: [{ name: "Mira", description: "red coat", reference: source }],
      spread: true,
      size: "high",
    }).body.get("prompt");
    for (const prompt of [textOnly, withPhoto]) {
      assert.match(prompt, /cartoon from scratch/, style);
      assert.match(prompt, /individual facial proportions.*adults natural head sizes/i, style);
      assert.doesNotMatch(
        prompt,
        /dot or curved eyes|oversized heads|takes priority over photographic likeness/i,
        style,
      );
      if (styles.includes(style)) assert.ok(prompt.includes(artDirection(style)), style);
    }
    assert.match(withPhoto, /main view anchors likeness.*jawline.*hairline.*facial hair/i, style);
    assert.match(withPhoto, /own features take priority over the style example/, style);
  }
});

test("both cover guides leave room for 14 family photos in the correct groups", () => {
  const { body } = buildImageRequest({
    ...illustration,
    styleReference: source,
    characterGuide: source,
    characters: [5, 5, 2].map((n, i) => ({
      name: "Hero " + i,
      description: "",
      references: Array(n).fill(source),
    })),
    details: ["Kite", "Quilt"].map((label) => ({ label, image: source })),
  });
  assert.equal(body.getAll("image[]").length, 16);
  assert.match(body.get("prompt"), /Hero 0.*Image 3/);
  assert.match(body.get("prompt"), /Hero 2.*Image 13.*Image 14/);
  assert.match(body.get("prompt"), /Image 16.*Quilt/);
});

test("OpenAI switches from JSON generation to multipart edits when references are present", async () => {
  const plain = buildImageRequest(illustration);
  assert.equal(plain.endpoint, "images/generations");
  assert.equal(plain.body.model, "gpt-image-2.6-flare");
  assert.equal(plain.body.quality, "medium");
  assert.equal(plain.body.size, "1024x1024");
  assert.equal(plain.body.background, "opaque");
  const request = buildImageRequest({
    ...illustration,
    spread: true,
    size: "high",
    characters: [
      {
        name: "Mira",
        description: "red coat",
        reference: new Blob(["photo"], { type: "image/jpeg" }),
      },
    ],
    styleReference: source,
  });
  assert.equal(request.endpoint, "images/edits");
  assert.equal(request.body.get("model"), "gpt-image-2.6-sunburst");
  assert.equal(request.body.get("quality"), "high");
  assert.equal(request.body.get("size"), "3840x1920");
  assert.match(request.body.get("prompt"), /Mira.*Image 2/);
  assert.deepEqual(await Promise.all(request.body.getAll("image[]").map((f) => f.text())), [
    "source",
    "photo",
  ]);
  for (const operation of ["edit", "add", "separate", "editLayer"]) {
    assert.throws(
      () => buildImageRequest({ ...illustration, operation }),
      /requires an illustration/,
    );
    const { body } = buildImageRequest({ ...illustration, operation, source, size: "high" });
    assert.equal(body.get("size"), "2880x2880");
    assert.equal(body.get("background"), operation === "edit" ? "opaque" : "transparent");
    assert.equal(body.get("output_format"), operation === "edit" ? "jpeg" : "png");
    assert.equal(body.getAll("image[]").length, 1);
    if (operation === "separate") assert.doesNotMatch(body.get("prompt"), /cartoon from scratch/);
    else assert.match(body.get("prompt"), /only to new or changed artwork/);
  }
});

async function fixture(width, height, format, alpha = 1) {
  const bytes = await sharp({
    create: { width, height, channels: 4, background: { r: 60, g: 100, b: 180, alpha } },
  })
    .toFormat(format)
    .toBuffer();
  return { data: [{ b64_json: bytes.toString("base64") }] };
}

test("subject separation validates visible transparency and sends the cutout with the background repair", async (t) => {
  const spec = { ...illustration, source, operation: "separate" };
  const subject = await fixture(1024, 1024, "png", 0.5);
  const base = await fixture(1024, 1024, "jpeg");
  const responses = [
    subject,
    base,
    subject,
    await fixture(1024, 1024, "png"),
    await fixture(1024, 1024, "png", 0),
    { data: [] },
  ];
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, body: options.body, headers: options.headers });
    return Response.json(responses.shift());
  });
  const images = await renderIllustration(spec);
  assert.deepEqual(
    images.map((i) => i.type),
    ["image/jpeg", "image/png"],
  );
  assert.ok(
    requests.every(
      (r) => r.url === "https://api.openai.com/v1/images/edits" && !r.headers.has("content-type"),
    ),
  );
  assert.equal(requests[0].body.get("background"), "transparent");
  assert.equal(requests[1].body.get("background"), "opaque");
  assert.equal(requests[1].body.getAll("image[]").length, 2);
  await assert.rejects(renderIllustration({ ...spec, size: "high" }), /resolution/);
  await assert.rejects(renderIllustration(spec), /transparent/);
  await assert.rejects(renderIllustration(spec), /transparent/);
  await assert.rejects(renderIllustration(spec), /one image/);
});

test("a failed background repair leaves the original intact and releases the revision", async (t) => {
  const { ctx, jobs, storedBook } = context({ ...paid, live: false });
  Object.assign(storedBook, { coverSize: "1K", coverImageId: "cover", artStyle: "pastel" });
  const pageId = ctx.db.insert("pages", { bookId: book._id, imageId: "original", imageSize: "1K" });
  const subject = await fixture(1024, 1024, "png", 0.5);
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () =>
    ++calls === 1
      ? Response.json(subject)
      : new Response("private provider message", { status: 503 }),
  );
  const worker = {
    runQuery: (_, args) =>
      args.jobId ? renderContext._handler(ctx, args) : ctx.db.get(args.pageId),
    runMutation: (_, args) =>
      args.type
        ? reserveRender(ctx, storedBook, args.type, pageId)
        : failRender._handler(ctx, args),
    storage: { get: () => source },
  };
  await assert.rejects(
    regeneratePageImage._handler(worker, { pageId, operation: "separate", newPrompt: "The fox" }),
    (err) => err.message.includes("503") && !err.message.includes("private"),
  );
  assert.equal(calls, 2);
  assert.equal(ctx.db.get(pageId).imageId, "original");
  assert.equal(jobs[0].status, "failed");
  assert.equal((await getRenderAccess(ctx, storedBook)).remaining, 5);
});

test("PDF coordinates match a centered layer moved right and down", () => {
  assert.deepEqual(layerPlacement({ x: 0, y: 0, scale: 1 }, 630, 630), {
    x: 0,
    y: 0,
    width: 630,
    height: 630,
  });
  assert.deepEqual(layerPlacement({ x: 0.25, y: 0.125, scale: 0.5 }, 640, 640), {
    x: 320,
    y: 80,
    width: 320,
    height: 320,
  });
});

test("digital PDF embeds the cover, base image, movable overlay and text, and rejects missing artwork", async () => {
  const pixel = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAFAAI/5AimAAAAAElFTkSuQmCC",
    "base64",
  );
  const layer = { imageId: "layer", x: 0.25, y: 0, scale: 0.5 };
  const page = {
    pageNumber: 1,
    pageType: "story",
    textContent: "Hello fox!",
    imageId: "base",
    layers: [layer],
  };
  const seen = [];
  let output;
  const ctx = {
    runQuery: () =>
      seen.length
        ? [page]
        : (seen.push("book"), { ...book, coverImageId: "cover", pairedSpreads: true }),
    storage: {
      get(id) {
        seen.push(id);
        return new Blob([pixel], { type: "image/png" });
      },
      store(blob) {
        output = blob;
        return "pdf";
      },
      getUrl: () => "local.pdf",
    },
  };
  const exportBook = () => generateInteriorPdf._handler(ctx, { bookId: book._id, digital: true });
  await exportBook();
  assert.deepEqual(seen, ["book", "cover", "base", "layer"]);
  const pdf = await PDFDocument.load(await output.arrayBuffer());
  assert.equal(pdf.getPageCount(), 2);
  assert.equal(pdf.catalog.get(PDFName.of("PageLayout")).toString(), "/TwoPageLeft");
  seen.length = 0;
  ctx.storage.get = () => null;
  await assert.rejects(exportBook(), /Missing artwork/);
});

test("paid panoramas split into two correctly ordered 1920px square pages without rescaling", async (t) => {
  const create = { width: 1920, height: 1920, channels: 3, background: "#2359df" };
  const bytes = await sharp({ create })
    .extend({ right: 1920, background: "#ea4335" })
    .png()
    .toBuffer();
  const reply = { data: [{ b64_json: bytes.toString("base64") }] };
  t.mock.method(globalThis, "fetch", async () => Response.json(reply));
  const halves = await renderIllustration({ ...illustration, size: "high", spread: true });
  assert.equal(halves.length, 2);
  for (const [index, file] of halves.entries()) {
    const image = sharp(Buffer.from(await file.arrayBuffer()));
    const { width, height, format } = await image.metadata();
    assert.deepEqual([width, height, format], [1920, 1920, "jpeg"]);
    const [red, , blue] = await image.resize(1, 1).raw().toBuffer();
    assert.ok(index === 0 ? blue > red : red > blue);
  }
});

test("legacy high-resolution credits and already rendered pages survive the provider change", async () => {
  const { ctx, jobs, storedBook } = context();
  Object.assign(storedBook, { coverImageId: "cover", coverSize: "4K" });
  jobs.push({ type: "single_image", status: "completed", size: "4K" });
  assert.equal((await getRenderAccess(ctx, storedBook)).remaining, 4);
  await assert.rejects(reserveRender(ctx, storedBook, "story"), /already/);
  const jobId = await reserveRender(ctx, storedBook, "cover");
  assert.equal(ctx.db.get(jobId).size, "high");
  assert.equal((await getRenderAccess(ctx, storedBook)).remaining, 3);
});

test("a 24-page test book resumes a failed spread, reuses style, and finishes in 12 successful images", async (t) => {
  const { ctx, jobs, storedBook, scheduled } = context({ ...paid, live: false });
  Object.assign(storedBook, storyInput);
  ctx.db.insert("characters", storyInput.characters[0]);
  const mutations = { beginStoryReview, saveStory, saveArtwork, failRender };
  const requests = [];
  const stored = new Map();
  const worker = {
    runQuery: (_, args) => renderContext._handler(ctx, args),
    runMutation: (ref, args) =>
      mutations[getFunctionName(ref).split(":").at(-1)]._handler(ctx, args),
    runAction: (_, args) => generateStory._handler(worker, args),
    storage: {
      get: (id) => stored.get(id),
      store: (blob) => {
        const id = "art" + (stored.size + 1);
        stored.set(id, blob);
        return id;
      },
    },
  };
  const wide = await fixture(2048, 1024, "png");
  const square = await fixture(1024, 1024, "jpeg");
  let stories = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/responses")) {
      stories++;
      return Response.json(
        storyResponse(
          JSON.parse(options.body).text.format.name === "picture_book_review"
            ? review(storyPayload())
            : storyPayload(),
        ),
      );
    }
    const form = options.body instanceof FormData;
    const body = form ? Object.fromEntries(options.body) : JSON.parse(options.body);
    requests.push({ url, body });
    if (requests.length === 2) return new Response(null, { status: 503 });
    return Response.json(body.size === "2048x1024" ? wide : square);
  });
  const tick = async () => {
    const idx = scheduled.findIndex((s) => s.delay === 0);
    assert.notEqual(idx, -1);
    await renderNext._handler(worker, scheduled.splice(idx, 1)[0].args);
  };
  await reserveRender(ctx, storedBook, "story");
  await tick();
  await tick();
  await assert.rejects(tick(), /503/);
  assert.equal(jobs[0].status, "failed");
  assert.equal(stored.size, 2);
  await reserveRender(ctx, storedBook, "story");
  for (let i = 0; i < 11; i++) await tick();
  assert.equal(stories, 2);
  assert.equal(requests.length, 13);
  assert.equal(stored.size, 23);
  assert.ok(requests.every((r) => r.url.endsWith("/images/edits") && r.body["image[]"]));
  assert.equal(requests[0].body["image[]"].type, "image/webp");
  assert.match(requests[0].body.prompt, /Image 1 sets the drawing style ONLY/);
  for (const { body } of requests.slice(1)) {
    assert.equal(body["image[]"].type, "image/jpeg");
    assert.match(body.prompt, /Image 1 is an earlier page/);
    assert.match(body.prompt, /simplified cartoon proportions/);
  }
  assert.ok(requests.slice(0, -1).every((r) => r.body.size === "2048x1024"));
  assert.equal(requests.at(-1).body.size, "1024x1024");
  assert.equal(storedBook.coverSize, "1K");
  assert.equal(storedBook.coverImageId, "art23");
  assert.equal(jobs[0].status, "completed");
  const pages = ctx.db.query("pages").collect();
  assert.equal(pages.length, 24);
  assert.ok(pages.every((p) => p.imageSize === "1K" && stored.has(p.imageId)));
  assert.equal(pages[0].imageId, pages[1].imageId);
  assert.equal(pages.at(-1).imageId, pages.at(-2).imageId);
  assert.equal((await getRenderAccess(ctx, storedBook)).remaining, 5);
  await assert.rejects(reserveRender(ctx, storedBook, "story"), /already/);
  const ids = pages.map((p) => p._id);
  const move = (pageIds) =>
    reorderPages._handler(
      { ...ctx, auth: { getUserIdentity: async () => ({ subject: "owner" }) } },
      { bookId: book._id, pageIds },
    );
  await assert.rejects(move([ids[0], ids[2], ids[1], ...ids.slice(3)]), /both pages/);
  await move([ids[0], ids[3], ids[4], ids[1], ids[2], ...ids.slice(5)]);
  assert.equal(ctx.db.get(ids[3]).pageNumber, 2);
  assert.equal(ctx.db.get(ids[4]).pageNumber, 3);
});

test("splitting, moving and editing a layer keeps the background, placement and credits consistent", async () => {
  const { ctx, storedBook } = context();
  Object.assign(storedBook, { coverImageId: "cover", coverSize: "4K" });
  const pageId = ctx.db.insert("pages", {
    bookId: book._id,
    imageId: "original",
    imageGenerationCount: 0,
    layers: [{ imageId: "branch", x: 0, y: 0, scale: 1, label: "Branch" }],
  });
  const jobId = await reserveRender(ctx, storedBook, "single_image", pageId);
  await saveArtwork._handler(ctx, {
    jobId,
    pageId,
    images: ["base", "fox"],
    operation: "separate",
    label: "Fox",
  });
  const position = { pageId, imageId: "fox", x: 0.15, y: -0.2, scale: 0.7 };
  const asUser = (subject) => ({ ...ctx, auth: { getUserIdentity: async () => ({ subject }) } });
  await assert.rejects(moveLayer._handler(asUser("other"), position));
  await assert.rejects(moveLayer._handler(asUser("owner"), { ...position, scale: -2 }));
  await moveLayer._handler(asUser("owner"), position);
  assert.equal((await getRenderAccess(ctx, storedBook)).remaining, 4);
  const edit = await reserveRender(ctx, storedBook, "single_image", pageId);
  await saveArtwork._handler(ctx, {
    jobId: edit,
    pageId,
    images: ["red-fox"],
    operation: "editLayer",
    layerId: "fox",
  });
  const history = await ctx.db.query("creations").collect();
  assert.deepEqual(
    history.map((row) => row.images),
    [["red-fox"], ["base", "fox"]],
  );
  assert.ok(
    history.every(
      (row) => row.userId === book.userId && row.bookId === book._id && row.kind === "illustration",
    ),
  );
  const page = ctx.db.get(pageId);
  assert.equal(page.imageId, "base");
  assert.equal(page.layers[1].imageId, "branch");
  assert.deepEqual(page.layers[0], {
    imageId: "red-fox",
    label: "Fox",
    x: 0.15,
    y: -0.2,
    scale: 0.7,
  });
  assert.equal((await getRenderAccess(ctx, storedBook)).remaining, 3);
});

test("a planner story uses the family’s actual brief and pauses for review before any art", async (t) => {
  const { ctx, storedBook, scheduled, jobs } = context();
  const preferences = {
    age: 2,
    pronouns: "She / her",
    reader: "An adult reads aloud",
    voice: "Rhyming",
    genres: ["Silly story", "Bedtime"],
    moods: ["Playful", "Cozy"],
    goals: ["Explore feelings"],
    places: ["At home"],
    details: "Pink Bunny hops on the sofa",
    dedication: "For our little jumper",
  };
  Object.assign(storedBook, storyInput, {
    title: "Lennon and Pink Bunny’s Hop, Hop, Flop!",
    theme: "Silly story, Bedtime",
    mood: "Playful",
    setting: { primary: "At home" },
    preferences,
  });
  ctx.db.insert("characters", { name: "Lennon", role: "main", description: "Loves jumping" });
  const requests = [];
  const newScene = {
    sceneNumber: 2,
    rightText: "Pink Bunny hopped up high.",
    imagePrompt: "Lennon catches Pink Bunny just above the sofa.",
  };
  storedBook.previewCoverId = "original-cover";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.ok(url.endsWith("/responses"));
    const request = JSON.parse(options.body);
    requests.push(request);
    if (request.text.format.name === "picture_book_review") {
      assert.match(jobs[0].currentStep, /Checking/);
      assert.ok(storedBook.pendingStory);
      assert.equal(ctx.db.query("pages").collect().length, 0);
      if (requests.length === 2) return new Response(null, { status: 503 });
      return Response.json(storyResponse(review(JSON.parse(request.input), newScene)));
    }
    const story = storyPayload();
    delete story.closingText;
    story.premises = ["Lennon makes a nest.", "Pink Bunny jumps.", "The cushions tumble."];
    story.chosenPremise = 2;
    story.storyboard = story.spreads.map((_, i) => "Lennon moves cushion " + (i + 1) + ".");
    story.spreads = story.spreads.map((_, i) => ({
      imagePrompt: "Lennon helps Pink Bunny jump over " + (i + 1) + " cushions",
      rightText:
        i === 10 ? "One last hop into bed." : i % 3 ? "Hop over cushion " + (i + 1) + "!" : "Hop!",
    }));
    return Response.json(storyResponse(story));
  });
  const render = async () => {
    const jobId = await reserveRender(ctx, storedBook, "story");
    scheduled.splice(
      scheduled.findIndex((j) => j.delay === 0),
      1,
    );
    const runMutation = (ref, args) =>
      ({ beginStoryReview, saveStory, failRender })[
        getFunctionName(ref).split(":").at(-1)
      ]._handler(ctx, args);
    await renderNext._handler(
      {
        runQuery: (_, args) => renderContext._handler(ctx, args),
        runAction: (_, args) => generateStory._handler({ runMutation }, args),
        runMutation,
      },
      { jobId },
    );
  };
  await assert.rejects(render, /503/);
  assert.equal(jobs[0].status, "failed");
  assert.equal(ctx.db.query("pages").collect().length, 0);
  assert.equal(ctx.db.query("creations").collect().length, 0);
  assert.equal(storedBook.previewCoverId, "original-cover");
  assert.ok(storedBook.pendingStory);
  await render();
  assert.equal(storedBook.pendingStory, undefined);
  assert.equal(storedBook.previewCoverId, "original-cover");
  assert.deepEqual(
    requests.map((r) => r.text.format.name),
    ["picture_book", "picture_book_review", "picture_book_review"],
  );
  const [request, editor, retry] = requests;
  assert.equal(editor.input, retry.input);
  assert.match(editor.instructions, /For bedtime, slow the rhythm/);
  assert.match(editor.instructions, /For comedy, establish a pattern twice/);
  assert.match(editor.instructions, /toddler/);
  assert.match(editor.instructions, /Write in rhyme throughout/);
  assert.doesNotMatch(editor.instructions, /For a mystery|Scenes 4–6/);
  assert.deepEqual(JSON.parse(editor.input).brief, JSON.parse(request.input));
  assert.deepEqual(JSON.parse(request.input).preferences, preferences);
  assert.doesNotMatch(request.input + request.instructions, /Pip\b|pancakes|ages 3–8/i);
  assert.match(request.instructions, /rhyme/i);
  assert.match(request.instructions, /toddler/i);
  assert.match(request.instructions, /For bedtime, slow the rhythm/);
  assert.match(request.instructions, /For comedy, establish a pattern twice/);
  assert.doesNotMatch(request.instructions, /For a mystery, plant a fair clue/);
  assert.equal(
    scheduled.some((j) => j.delay === 0),
    false,
  );
  assert.equal(jobs[0].status, "completed");
  assert.equal(storedBook.awaitingApproval, true);
  await assert.rejects(reserveRender(ctx, storedBook, "story"), /approve/i);
  ctx.auth = { getUserIdentity: async () => ({ subject: "owner" }) };
  const text = ctx.db
    .query("pages")
    .collect()
    .slice(1)
    .map((p) => p.textContent);
  assert.equal(text[0], "");
  assert.equal(text[1], "Hop!");
  const firstVersion = ctx.db
    .query("creations")
    .collect()
    .find((row) => row.kind === "story");
  assert.equal(firstVersion.userId, storedBook.userId);
  assert.ok(firstVersion.text.includes("Hop!"));
  assert.ok(firstVersion.output.includes("Hop!"));
  const archived = JSON.parse(firstVersion.output);
  assert.deepEqual(archived.editor.output, review(JSON.parse(editor.input), newScene));
  assert.deepEqual(archived.editor.input, JSON.parse(editor.input));
  assert.ok(!archived.writer.spreads[1].rightText.includes(newScene.rightText));
  assert.equal(text[3], newScene.rightText);
  assert.equal(ctx.db.query("pages").collect()[3].imagePrompt, newScene.imagePrompt);
  assert.ok(firstVersion.text.includes(newScene.rightText));
  assert.equal(JSON.parse(firstVersion.input).title, storedBook.title);
  assert.equal(text.at(-1), preferences.dedication);
  assert.equal(ctx.db.query("pages").collect().at(-1).pageType, "dedication");
  text[22] = "For Lennon";
  text[1] = "One hop, two hops.";
  const save = (approve) => saveManuscript._handler(ctx, { bookId: storedBook._id, text, approve });
  text[0] = "Misplaced text";
  await assert.rejects(save(false), /draft/);
  text[0] = "";
  await save(false);
  assert.equal(storedBook.awaitingApproval, true);
  assert.equal(storedBook.pictureAndText, true);
  assert.equal(ctx.db.query("pages").collect()[2].textContent, text[1]);
  assert.equal(storedBook.preferences.dedication, "For Lennon");
  ctx.storage = { getUrl: async (id) => id };
  const resumed = await illustrationStatus._handler(ctx, { bookId: storedBook._id });
  assert.deepEqual(resumed.manuscript, text.slice(0, -1));
  assert.equal(resumed.pictures[0].text, "Hop!");
  assert.match(resumed.pictures[0].picture, /Lennon helps Pink Bunny/);
  assert.equal(resumed.choices.preferences.dedication, "For Lennon");
  text[22] = "";
  text[21] = "";
  await save(false);
  await assert.rejects(save(true), /draft/);
  text[21] = "The end.";
  assert.equal(
    scheduled.some((j) => j.delay === 0),
    false,
  );
  await save(true);
  assert.equal(storedBook.awaitingApproval, false);
  assert.equal(scheduled.filter((j) => j.delay === 0).length, 1);
  await assert.rejects(save(true), /waiting for review/);
});

test("checkout stores ordered photo groups and reloads them for paid art and revisions", async () => {
  const { ctx } = context();
  ctx.auth = { getUserIdentity: async () => ({ subject: "owner" }) };
  ctx.db.system = { get: async () => ({ size: 5, contentType: "image/webp" }) };
  ctx.storage = { get: async (id) => new Blob([id], { type: "image/webp" }) };
  const input = {
    title: "The Red Star",
    theme: "Bedtime",
    mood: "Cozy",
    artStyle: "Watercolor",
    setting: { primary: "At home" },
    preferences: {
      age: 4,
      pronouns: "",
      reader: "An adult reads aloud",
      voice: "Classic storytelling",
      genres: ["Bedtime"],
      places: ["At home"],
      goals: ["Just for fun"],
      moods: ["Cozy"],
      details: "",
      dedication: "",
      visualDetails: ["Blue blanket"],
    },
    detailImageIds: ["blanket"],
    characters: [
      {
        name: "Mira",
        role: "main",
        description: "Round glasses",
        illustrationNotes: "Red shirt",
        referenceImageId: "face",
        additionalReferenceImageIds: ["profile", "hair", "side", "smile"],
      },
      {
        name: "Flop",
        role: "supporting",
        description: "Mended paw",
        relationship: "Favorite stuffed toy",
        referenceImageId: "toy",
      },
    ],
  };
  const create = (args) => createBookWithCharacters._handler(ctx, args);
  await assert.rejects(create({ ...input, detailImageIds: [] }), /label/);
  await assert.rejects(
    create({ ...input, characters: [{ ...input.characters[0], referenceImageId: undefined }] }),
    /main photo/,
  );
  await assert.rejects(
    create({
      ...input,
      characters: [
        { ...input.characters[0], additionalReferenceImageIds: ["1", "2", "3", "4", "5"] },
      ],
    }),
    /four more/,
  );
  await assert.rejects(
    create({
      ...input,
      characters: [
        input.characters[0],
        { ...input.characters[0], name: "Sky", role: "supporting" },
        { ...input.characters[0], name: "Ash", role: "supporting" },
      ],
    }),
    /14 reference photos/,
  );
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array([1, 2, 3]));
  const previewCover = { id: "preview", digest };
  await assert.rejects(create({ ...input, previewCover }), /generated cover/);
  ctx.db.system.get = async (id) =>
    id === "preview"
      ? { size: 3, contentType: "image/jpeg", sha256: Buffer.from(digest).toString("base64") }
      : { size: 5, contentType: "image/webp" };
  await assert.rejects(
    create({ ...input, previewCover: { id: "preview", digest: new ArrayBuffer(32) } }),
    /generated cover/,
  );
  const { bookId, characterIds } = await create({ ...input, previewCover });
  const saved = ctx.db.get(bookId);
  assert.equal(saved.previewCoverId, "preview");
  assert.equal(saved.coverByline, "For Mira");
  assert.equal(saved.coverImageId, undefined);
  ctx.storage.getUrl = async (id) => "/storage/" + id;
  const status = await illustrationStatus._handler(ctx, { bookId });
  assert.equal(status.coverUrl, "/storage/preview");
  assert.equal(status.ready, false);
  const characters = await getReferences(
    ctx,
    characterIds.map((id) => ctx.db.get(id)),
  );
  const details = await getDetailReferences(ctx, ctx.db.get(bookId));
  for (const options of [
    { styleReference: source, previousPage: true },
    { operation: "edit", source },
  ]) {
    const { body } = buildImageRequest({ ...illustration, ...options, characters, details });
    const prompt = body.get("prompt");
    assert.match(prompt, /Mira.*Round glasses.*Image 2.*Image 3, Image 4, Image 5, Image 6/);
    assert.match(prompt, /Mira.*"illustrationNotes":"Red shirt".*Image 2/);
    assert.match(prompt, /override conflicting clothing/);
    if (options.operation === "edit") assert.match(prompt, /requested edit takes precedence/);
    assert.match(prompt, /Flop.*Favorite stuffed toy.*Mended paw.*Image 7/);
    assert.match(prompt, /exclude the holder/);
    assert.match(prompt, /Image 8.*Blue blanket/);
    assert.deepEqual(await Promise.all(body.getAll("image[]").map((file) => file.text())), [
      "source",
      "face",
      "profile",
      "hair",
      "side",
      "smile",
      "toy",
      "blanket",
    ]);
  }
  ctx.storage.get = async () => null;
  const castOnly = await getReferences(
    ctx,
    characterIds.map((id) => ctx.db.get(id)),
    false,
  );
  for (const operation of ["add", "separate", "editLayer"]) {
    const { body } = buildImageRequest({
      ...illustration,
      source,
      operation,
      characters: castOnly,
    });
    assert.match(body.get("prompt"), /Flop.*Favorite stuffed toy.*Mended paw/);
    if (operation === "separate") assert.doesNotMatch(body.get("prompt"), /Red shirt/);
    assert.equal(body.getAll("image[]").length, 1);
  }
  await assert.rejects(getDetailReferences(ctx, ctx.db.get(bookId)), /missing/);
});

test("likeness notes only update this book’s cast before approval and start no generation", async () => {
  const { ctx, storedBook, scheduled } = context();
  storedBook.preferences = { age: 4, goals: ["Be myself"] };
  const characterId = ctx.db.insert("characters", {
    bookId: storedBook._id,
    name: "Jo",
    role: "supporting",
    description: "Loves music",
    referenceImageId: "photo",
  });
  const another = ctx.db.insert("characters", { bookId: "different", name: "Kai" });
  ctx.auth = { getUserIdentity: async () => ({ subject: "owner" }) };
  const save = (notes, id = characterId) =>
    saveArtNotes._handler(ctx, {
      bookId: storedBook._id,
      changes: [{ characterId: id, notes }],
    });
  await assert.rejects(save("Short beard"), /review/);
  storedBook.awaitingApproval = true;
  await assert.rejects(save("Short beard", another), /cast/);
  await assert.rejects(save("x".repeat(201)), /illustration details/);
  await save("  Short beard, one dimple  ");
  assert.equal(ctx.db.get(characterId).illustrationNotes, "Short beard, one dimple");
  const status = await illustrationStatus._handler(ctx, { bookId: storedBook._id });
  assert.equal(status.title, storedBook.title);
  assert.deepEqual(status.choices.preferences.goals, ["Be myself"]);
  assert.deepEqual(
    status.choices.characters.find((c) => c._id === characterId),
    {
      _id: characterId,
      name: "Jo",
      illustrationNotes: "Short beard, one dimple",
    },
  );
  const [reference] = await getReferences(
    { storage: { get: async () => source } },
    [ctx.db.get(characterId)],
    true,
  );
  assert.equal(reference.illustrationNotes, "Short beard, one dimple");
  assert.equal(ctx.db.get(characterId).referenceImageId, "photo");
  await save("");
  assert.equal(ctx.db.get(characterId).illustrationNotes, undefined);
  ctx.auth = { getUserIdentity: async () => ({ subject: "other" }) };
  await assert.rejects(save("New look"));
  assert.equal(await illustrationStatus._handler(ctx, { bookId: storedBook._id }), null);
  assert.equal(scheduled.length, 0);
});

test("planner renders 11 square scenes from facing words and keeps the approved cover through export", async (t) => {
  const { ctx, storedBook, scheduled } = context({ ...paid, live: false });
  ctx.auth = { getUserIdentity: async () => ({ subject: "owner" }) };
  Object.assign(storedBook, storyInput, {
    previewCoverId: "approved",
    coverByline: "For Mira",
    pairedSpreads: true,
    pictureAndText: true,
  });
  ctx.db.insert("characters", {
    name: "Mira",
    role: "main",
    bookId: storedBook._id,
    illustrationNotes: "Wear a red shirt in the story.",
    description: "Private reference instructions",
    order: 0,
  });
  for (let n = 1; n <= 24; n++) {
    ctx.db.insert("pages", {
      bookId: book._id,
      pageNumber: n,
      pageType: n === 1 ? "title" : n === 24 ? "dedication" : "story",
      textContent: n === 1 ? storedBook.title : n === 24 ? "" : n % 2 ? "Edited words " + n : "",
      textPosition: "middle",
      imagePrompt: "The fox is in the meadow.",
      plannedText: n === 4 ? "Old words" : undefined,
      visualState: n === 2 ? "Mira holds the kite." : n % 2 ? undefined : "Old staging",
      imageGenerationCount: 0,
    });
  }
  const square = await fixture(1024, 1024, "jpeg");
  const approved = await fixture(256, 256, "jpeg");
  const bytes = Buffer.from(approved.data[0].b64_json, "base64");
  const stored = new Map([["approved", new Blob([bytes], { type: "image/jpeg" })]]);
  const mutations = { saveArtwork, failRender, claimArtReview, finishArtReview };
  const worker = {
    runQuery: (_, args) => renderContext._handler(ctx, args),
    runMutation: (ref, args) =>
      mutations[getFunctionName(ref).split(":").at(-1)]._handler(ctx, args),
    storage: {
      get: (id) => stored.get(id),
      getUrl: (id) => "/storage/" + id,
      store: (blob) => {
        const id = "art" + stored.size;
        stored.set(id, blob);
        return id;
      },
    },
  };
  let count = 0;
  t.mock.method(globalThis, "fetch", async (url, { body }) => {
    assert.ok(url.endsWith("/images/edits"));
    assert.equal(body.get("size"), "1024x1024");
    if (!count) assert.deepEqual(Buffer.from(await body.get("image[]").arrayBuffer()), bytes);
    const prompt = body.get("prompt");
    const n = count * 2 + 3;
    assert.ok(prompt.includes(JSON.stringify({ sceneText: "Edited words " + n }).slice(1, -1)));
    assert.equal(prompt.includes('"previousText":'), count > 0);
    assert.equal(prompt.includes('"nextText":'), count < 10);
    if (count > 0) assert.ok(prompt.includes('"previousText":"Edited words ' + (n - 2) + '"'));
    if (count < 10) assert.ok(prompt.includes('"nextText":"Edited words ' + (n + 2) + '"'));
    assert.equal(prompt.includes("The fox is in the meadow."), count !== 1);
    assert.doesNotMatch(body.get("prompt"), /panorama|text added later/);
    count++;
    return Response.json(square);
  });
  await reserveRender(ctx, storedBook, "story");
  const rendering = (s) => s.delay === 0 && getFunctionName(s.ref) === "books/actions:renderNext";
  while (scheduled.some(rendering)) {
    const idx = scheduled.findIndex(rendering);
    await renderNext._handler(worker, scheduled.splice(idx, 1)[0].args);
  }
  assert.equal(count, 11);
  assert.equal(stored.size, 12);
  assert.equal(storedBook.artReview.status, "queued");
  const checks = scheduled.filter((s) => getFunctionName(s.ref) === "books/actions:reviewArtwork");
  assert.equal(checks.length, 1);
  const report = artworkReport();
  report.scenes[1].issue = "The kite switches hands without a handoff.";
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, { body }) => {
    calls.push(JSON.parse(body));
    return Response.json(storyResponse(report));
  });
  await reviewArtwork._handler(worker, checks[0].args);
  await reviewArtwork._handler(worker, checks[0].args);
  await finishArtReview._handler(ctx, checks[0].args);
  assert.equal(calls.length, 1);
  const [{ content }] = calls[0].input;
  assert.equal(content.filter((part) => part.type === "input_image").length, 12);
  assert.equal(content[1].image_url.startsWith("data:image/jpeg;base64,"), true);
  assert.deepEqual(JSON.parse(content[0].text).cast, [
    { name: "Mira", illustrationNotes: "Wear a red shirt in the story." },
  ]);
  assert.equal(JSON.parse(content[2].text).visualState, "Mira holds the kite.");
  assert.equal(JSON.parse(content[4].text).words, "Edited words 5");
  assert.doesNotMatch(
    JSON.stringify(content),
    /Old words|Old staging|in the meadow|Private reference/,
  );
  assert.equal(storedBook.artReview.status, "checked");
  assert.deepEqual(storedBook.artReview.issues, [report.scenes[1]]);
  assert.equal((await getRenderAccess(ctx, storedBook)).remaining, 5);
  const archived = ctx.db
    .query("creations")
    .collect()
    .find((c) => c.kind === "artReview");
  assert.equal(archived.userId, storedBook.userId);
  assert.equal(JSON.parse(archived.output).scenes.length, 11);
  assert.match(archived.text, /Pages 4–5/);
  assert.doesNotMatch(archived.input, /image_url|base64/);
  assert.equal(storedBook.coverImageId, "approved");
  assert.equal(storedBook.coverRegenerationCount, 0);
  const pages = ctx.db.query("pages").collect();
  for (const p of pages) {
    assert.equal(!!p.imageId, p.pageType === "story" && !(p.pageNumber % 2));
  }
  await assert.rejects(
    reserveRender(ctx, storedBook, "single_image", pages[2]._id),
    /illustrated page/,
  );
  await assert.rejects(
    updatePageText._handler(ctx, { pageId: pages[1]._id, textContent: "Over the illustration" }),
    /facing/,
  );
  const pdfCtx = {
    storage: worker.storage,
    runQuery: (ref) => (getFunctionName(ref).endsWith(":getBook") ? storedBook : pages),
  };
  const exportBook = () =>
    generateInteriorPdf._handler(pdfCtx, { bookId: book._id, digital: true });
  pages[4].textContent = "W".repeat(maxSceneText);
  pages[6].textContent = "Hop!\n".repeat(60).trim();
  const output = await exportBook();
  const pdf = await PDFDocument.load(await stored.get(output.storageId).arrayBuffer());
  assert.equal(pdf.getPageCount(), 24);
  assert.equal(pdf.catalog.get(PDFName.of("PageLayout")).toString(), "/TwoPageRight");
  const images = (i) =>
    pdf.getPage(i).node.Resources().lookup(PDFName.of("XObject"))?.keys().length ?? 0;
  assert.deepEqual([0, 1, 2, 3, 23].map(images), [2, 1, 0, 1, 1]);
  await updatePageText._handler(ctx, { pageId: pages[2]._id, textContent: "Another edit." });
  assert.equal(storedBook.artReview, undefined);
  pages[1].imageId = undefined;
  await assert.rejects(exportBook(), /Finish illustrating/);
});

test("an older draft keeps its ending exactly once after a save and a reload", async () => {
  const { ctx, storedBook } = context();
  Object.assign(storedBook, {
    awaitingApproval: true,
    pairedSpreads: true,
    preferences: { dedication: "For Ana" },
  });
  ctx.auth = { getUserIdentity: async () => ({ subject: "owner" }) };
  const bookId = storedBook._id;
  for (let n = 1; n <= 24; n++) {
    ctx.db.insert("pages", {
      bookId,
      pageNumber: n,
      pageType: n === 1 ? "title" : n === 24 ? "back_cover" : "story",
      textContent: n === 24 ? "Sleep tight." : "Words " + n,
      textPosition: "bottom",
      imagePrompt: "A meadow",
    });
  }
  const open = async () => {
    const data = await illustrationStatus._handler(ctx, { bookId });
    return editorDraft(data.manuscript, data.choices.preferences.dedication);
  };
  const text = await open();
  assert.equal(text[21], "Words 22\nWords 23\nSleep tight.");
  assert.equal(text[22], "For Ana");
  await saveManuscript._handler(ctx, { bookId, text, approve: false });
  assert.deepEqual(await open(), text);
  const last = ctx.db.query("pages").collect().at(-1);
  assert.equal(last.pageType, "dedication");
  assert.equal(last.imagePrompt, "");
  await updatePageText._handler(ctx, { pageId: last._id, textContent: "" });
  assert.equal((await open()).at(-1), "");
});

test("prose preserves verse when possible and reflows long sounds and excess breaks without losing words", async () => {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont("Times-Roman");
  const verse = "Up and down,\n\nround and round.";
  const height = 494;
  const width = 518;
  const original = passageLayouts(verse, 22, height).next().value;
  assert.equal(original.text, verse);
  assert.deepEqual(wrapText(verse, width, font, 22), verse.split("\n"));
  const crowded = "Hop!\n".repeat(60).trim();
  const flowed = passageLayouts(crowded, 22, height).next().value;
  assert.equal(flowed.text, crowded.replaceAll("\n", " "));
  for (const raw of [flowed.text, "W".repeat(maxSceneText)]) {
    const lines = wrapText(raw, width, font, 22);
    assert.equal(lines.join("").replaceAll(" ", ""), raw.replaceAll(" ", ""));
    assert.ok(lines.every((line) => font.widthOfTextAtSize(line, 22) <= width));
    assert.ok(lines.length * 22 * 1.4 <= height);
  }
});

function artworkReport() {
  return { scenes: Array.from({ length: 11 }, (_, i) => ({ sceneNumber: i + 1, issue: "" })) };
}

test("legacy books get an independent, linked review and keep both halves of every spread", async (t) => {
  const draft = storyPayload();
  const change = {
    sceneNumber: 2,
    leftText: "Look down.",
    rightText: "Two fox prints!",
    imagePrompt: "Mira kneels beside the prints.",
  };
  const approval = review(draft, change);
  approval.closingText = "Good night, fox.";
  const replies = [draft, approval];
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_, { body }) => {
    requests.push(JSON.parse(body));
    return Response.json(storyResponse(replies.shift()));
  });
  const result = await generateStory._handler({}, storyInput);
  assert.equal(requests.length, 2);
  assert.equal(JSON.parse(requests[1].input).closingText, draft.closingText);
  assert.equal(result.pages[3].textContent, change.leftText);
  assert.equal(result.pages[4].textContent, change.rightText);
  assert.equal(result.pages[3].imagePrompt, change.imagePrompt);
  assert.equal(result.pages[3].textPosition, draft.spreads[1].leftPosition);
  assert.equal(result.pages.at(-1).textContent, approval.closingText);
  assert.equal(result.pages[3].visualState, approval.continuity[1].visualState);
});

test("art review checks actual panorama pairs, rejects partial reports and never sends reference photos", async (t) => {
  const page = await fixture(512, 512, "jpeg");
  const jpeg = new Blob([Buffer.from(page.data[0].b64_json, "base64")], { type: "image/jpeg" });
  const pages = Array.from({ length: 24 }, (_, i) => ({
    pageNumber: i + 1,
    pageType: i === 0 ? "title" : i === 23 ? "back_cover" : "story",
    textContent: "line " + (i + 1),
    imageId: "image" + (i + 1),
  }));
  const ids = [];
  const input = {
    title: "Wind",
    coverImageId: "cover",
    artStyle: "Watercolor",
    cast: [],
    detailImageIds: ["reference"],
  };
  const run = () =>
    checkArtwork(input, pages, async (id) => {
      ids.push(id);
      return jpeg;
    });
  const report = artworkReport();
  const calls = t.mock.method(globalThis, "fetch", async (_, { body }) => {
    const request = JSON.parse(body);
    assert.equal(request.store, false);
    assert.equal(request.text.format.name, "illustration_review");
    const [{ content }] = request.input;
    assert.equal(content.length, 24);
    assert.deepEqual(JSON.parse(content[2].text), { sceneNumber: 1, words: "line 2 line 3" });
    assert.equal(JSON.parse(content[22].text).closingLine, "line 24");
    const { width, height } = await sharp(
      Buffer.from(content[3].image_url.split(",")[1], "base64"),
    ).metadata();
    assert.deepEqual([width, height], [1024, 512]);
    return Response.json(storyResponse(report));
  });
  assert.deepEqual((await run()).issues, []);
  assert.deepEqual(ids, ["cover", ...pages.slice(1, -1).map((p) => p.imageId)]);
  report.scenes.pop();
  await assert.rejects(run(), /Incomplete illustration review/);
  report.scenes.push({ sceneNumber: 11, issue: "contact@example.org" });
  await assert.rejects(run(), /Incomplete illustration review/);
  assert.equal(calls.mock.callCount(), 3);
});

test("a late or unavailable visual review never rewrites a book or spends a revision", async (t) => {
  const { ctx, storedBook } = context();
  const id = ctx.db.insert("generationJobs", {
    type: "story",
    bookId: book._id,
    size: "high",
    status: "completed",
  });
  Object.assign(storedBook, {
    artReview: { jobId: id, status: "queued", issues: [] },
    coverImageId: "cover",
    coverSize: "high",
  });
  const runMutation = (ref, args) =>
    ({ claimArtReview, finishArtReview })[getFunctionName(ref).split(":").at(-1)]._handler(
      ctx,
      args,
    );
  const api = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Unexpected call");
  });
  await reviewArtwork._handler({ runMutation, storage: { get: async () => null } }, { jobId: id });
  assert.equal(storedBook.artReview.status, "unavailable");
  assert.equal(api.mock.callCount(), 0);
  assert.equal(storedBook.coverImageId, "cover");
  assert.equal((await getRenderAccess(ctx, storedBook)).remaining, 5);
  storedBook.artReview = undefined;
  await finishArtReview._handler(ctx, {
    jobId: id,
    report: { issues: [], input: "old", output: "previous" },
  });
  assert.equal(storedBook.artReview, undefined);
  assert.equal(ctx.db.query("creations").collect()[0].kind, "artReview");
});
