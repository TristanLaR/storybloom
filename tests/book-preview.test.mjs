import { review } from "./story-fixtures.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { genres, settings, styles } from "../convex/lib/storyOptions";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { POST } from "../src/app/api/book-preview/route";
import { previewForm, requestPreview } from "../src/components/wizard/planner/preview-request";
import { newPerson, newPlan, readers } from "../src/components/wizard/planner/plan";

const url = "http://localhost:3140/api/book-preview";
const sample = () => ({
  ...newPlan(),
  genres: ["Adventure", "Mystery"],
  worlds: ["At home", "Cloud castle"],
  cast: [
    {
      ...newPerson("main"),
      name: "Robin",
      appearance: "Black curls",
      description: "Loves turtles",
    },
    { ...newPerson(), name: "Socks", relationship: "Family cat", appearance: "White paws" },
  ],
  agreed: true,
  age: "5",
  pronouns: "They / them",
  time: "Sunset",
  season: "Fall",
  goals: ["Build confidence", "Make friends"],
  moods: ["Magical", "Cozy"],
  voice: "Rhyming",
  reader: readers[1],
  details: "Find Nana’s missing red kite",
  style: "Paper cutout",
  title: "A Windy Day",
  author: "Jo",
  dedication: "To my little explorer",
  ownWorld: "unused place",
  pageEdits: { 0: "private notes" },
});

async function request(data, origin = "http://localhost:3140", headers = {}) {
  const req = new Request(url, {
    method: "POST",
    body: data,
    headers: { origin, "x-storybloom-preview": "1", ...headers },
  });
  req.headers.set("content-length", String((await req.clone().arrayBuffer()).byteLength));
  return POST(req);
}

function verifyBrief(text) {
  for (const expected of [
    "Adventure",
    "Mystery",
    "At home",
    "Cloud castle",
    "Robin",
    "Black curls",
    "Loves turtles",
    "Socks",
    "Family cat",
    '"readerAge":5',
    "They / them",
    "Sunset",
    "Fall",
    "Build confidence",
    "Make friends",
    "Magical",
    "Cozy",
    "Rhyming",
    readers[1],
    "Find Nana’s missing red kite",
    "Paper cutout",
    "A Windy Day",
    "Jo",
    "To my little explorer",
  ])
    assert.ok(text.includes(expected), expected);
  assert.doesNotMatch(text, /private notes|unused place|private.jpg/);
}

test("the title request uses the full text brief, never photos or page edits", async (t) => {
  process.env.OPENAI_API_KEY = "offline-test";
  const input = sample();
  input.cast[1].photo = new File(["private"], "private.jpg", { type: "image/jpeg" });
  const data = previewForm(input, "title");
  assert.equal(data.has("photo1"), false);
  assert.doesNotMatch(data.get("draft"), /private notes|unused place|private.jpg/);
  const title = "The Runaway Red Kite";
  const api = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      status: "completed",
      output: [
        {
          type: "message",
          content: [
            { type: "output_text", text: JSON.stringify({ title, alternate: "A Kite for Robin" }) },
          ],
        },
      ],
    }),
  );
  const response = await request(data);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { title });
  assert.equal(api.mock.callCount(), 1);
  const [endpoint, init] = api.mock.calls[0].arguments;
  assert.ok(endpoint.endsWith("/responses"));
  const payload = JSON.parse(init.body);
  assert.equal(payload.store, false);
  assert.equal(payload.model, "gpt-6-luna");
  assert.match(payload.instructions, /one vivid hook/);
  assert.match(payload.instructions, /at most 6 words and 40 characters/);
  assert.doesNotMatch(payload.input, /White paws/);
  verifyBrief(payload.input);
});

test("covers use the selected medium and the same cartoon guide with or without character photos", async (t) => {
  process.env.OPENAI_API_KEY = "offline-test";
  const input = sample();
  const jpeg = await sharp({
    create: { width: 1024, height: 1024, channels: 3, background: "#ffefba" },
  })
    .jpeg()
    .toBuffer();
  const photo = new File([jpeg], "private.jpg", { type: "image/jpeg" });
  const api = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [{ b64_json: jpeg.toString("base64") }] }),
  );
  for (const include of [false, true]) {
    input.cast[1].photo = include ? photo : undefined;
    const data = previewForm(input, "cover");
    assert.equal(data.has("photo1"), include);
    const response = await request(data);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), jpeg);
    const [endpoint, init] = api.mock.calls.at(-1).arguments;
    assert.ok(endpoint.endsWith("/images/edits"));
    assert.equal(init.body.get("size"), "1024x1024");
    verifyBrief(init.body.get("prompt"));
    assert.equal(init.body.get("prompt").includes("White paws"), !include);
    const images = init.body.getAll("image[]");
    assert.equal(images.length, include ? 3 : 2);
    assert.deepEqual(
      Buffer.from(await images[0].arrayBuffer()),
      await readFile("public/storybloom/wizard/style-3.webp"),
    );
    assert.deepEqual(
      Buffer.from(await images[1].arrayBuffer()),
      await readFile("public/storybloom/portrait.webp"),
    );
    assert.match(
      init.body.get("prompt"),
      /Image 2 sets the drawing style ONLY for character shapes/,
    );
    if (include) assert.deepEqual(Buffer.from(await images[2].arrayBuffer()), jpeg);
  }
  assert.equal(api.mock.callCount(), 2);
});

test("missing keys, foreign requests, incomplete drafts and unapproved photos never reach a model", async (t) => {
  const api = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("must not send");
  });
  delete process.env.OPENAI_API_KEY;
  assert.equal((await request(previewForm(sample(), "cover"))).status, 503);
  const loopback = await request(previewForm(sample(), "title"), "http://127.0.0.1:3140", {
    host: "127.0.0.1:3140",
    "sec-fetch-site": "same-origin",
  });
  assert.equal(loopback.status, 503);
  process.env.OPENAI_API_KEY = "offline-test";
  assert.equal(
    (await request(previewForm(sample(), "cover"), "https://other.example")).status,
    403,
  );
  assert.equal((await request(previewForm({ ...newPlan(), agreed: true }, "title"))).status, 400);
  const data = previewForm(sample(), "title");
  data.set("photo0", new Blob(["test"], { type: "image/png" }));
  assert.equal((await request(data)).status, 400);
  assert.equal(api.mock.callCount(), 0);
});

test("an unavailable image or a refused title does not leak provider details", async (t) => {
  process.env.OPENAI_API_KEY = "offline-test";
  const api = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      status: "completed",
      output: [{ type: "message", content: [{ type: "refusal", refusal: "private details" }] }],
    }),
  );
  for (const kind of ["title", "cover"]) {
    const response = await request(previewForm(sample(), kind));
    assert.equal(response.status, 502);
    assert.doesNotMatch(await response.text(), /private details|offline-test/);
  }
  assert.equal(api.mock.callCount(), 2);
});

test("the wizard requires the privacy agreement before sending book details", async (t) => {
  const plan = { ...sample(), agreed: false };
  for (const kind of ["title", "cover", "story"])
    assert.throws(() => previewForm(plan, kind), /privacy/);
  const data = previewForm(sample(), "cover");
  const draft = JSON.parse(data.get("draft"));
  draft.plan.agreed = false;
  data.set("draft", JSON.stringify(draft));
  const api = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected");
  });
  assert.equal((await request(data)).status, 403);
  assert.equal(api.mock.callCount(), 0);
});

function kiteStory() {
  return {
    premises: [
      "Socks finds the string.",
      "Robin traces the shadow.",
      "Robin follows a trail of bows.",
    ],
    chosenPremise: 1,
    storyboard: Array.from(
      { length: 11 },
      (_, i) => "Robin and Socks spot the kite from hill " + i,
    ),
    coverPrompt: "A kite",
    spreads: Array.from({ length: 11 }, (_, i) => ({
      imagePrompt: "Robin and Socks watch the kite make " + (i + 1) + " loops.",
      rightText: i ? "The kite loops " + i + " times." : "Our kite!",
    })),
  };
}

function storyResponse(data) {
  return Response.json({
    status: "completed",
    output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(data) }] }],
  });
}

function development(t) {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  process.env.OPENAI_API_KEY = "offline-test";
  t.after(() => {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  });
}

test("local story testing is explicit, text-only and unavailable in production", async (t) => {
  development(t);
  const api = t.mock.method(globalThis, "fetch", async (_, init) =>
    storyResponse(
      JSON.parse(init.body).text.format.name === "picture_book"
        ? kiteStory()
        : review(kiteStory(), {
            sceneNumber: 1,
            rightText: "Our kite!",
            imagePrompt: "Robin and Socks chase the ribbon between two hills.",
          }),
    ),
  );
  const data = previewForm(
    {
      ...sample(),
      detailPhotos: [
        {
          file: new File(["pixels"], "private.png", { type: "image/png" }),
          label: "Blue striped kite",
        },
      ],
    },
    "story",
  );
  process.env.NODE_ENV = "production";
  assert.equal((await request(data)).status, 403);
  process.env.NODE_ENV = "development";
  assert.equal((await request(data, "https://example.com", { host: "example.com" })).status, 403);
  assert.equal(api.mock.callCount(), 0);
  const response = await request(data);
  assert.equal(response.status, 200);
  const { manuscript, pictures } = await response.json();
  assert.equal(manuscript.length, 22);
  assert.equal(pictures.length, 11);
  assert.equal(pictures[0].text, manuscript[1]);
  assert.match(pictures[0].picture, /Robin and Socks/);
  assert.deepEqual(manuscript.slice(0, 2), ["", "Our kite!"]);
  assert.match(pictures[0].picture, /chase the ribbon/);
  assert.equal(api.mock.callCount(), 2);
  const editor = JSON.parse(api.mock.calls[1].arguments[1].body);
  assert.deepEqual(JSON.parse(editor.input).brief.preferences.visualDetails, ["Blue striped kite"]);
  assert.doesNotMatch(editor.input, /private.png|pixels/);
  const payload = JSON.parse(api.mock.calls[0].arguments[1].body);
  assert.equal(payload.model, "gpt-6.2-sol");
  assert.equal(JSON.parse(payload.input).preferences.details, sample().details);
  assert.deepEqual(JSON.parse(payload.input).preferences.visualDetails, ["Blue striped kite"]);
  assert.match(payload.instructions, /each supplied character name verbatim/);
  assert.match(payload.instructions, /spoken text alone.*requested moments/);
  assert.match(payload.instructions, /scene 11 a complete, memorable ending/);
  assert.match(payload.instructions, /Somebody, Wanted, But, So, Then/);
  assert.match(payload.instructions, /For a mystery, plant a fair clue/);
  assert.doesNotMatch(payload.instructions, /For bedtime, slow the rhythm/);
  assert.equal("closingText" in payload.text.format.schema.properties, false);
  assert.match(payload.instructions, /Scenes 1–3\..*setting and premise/);
  assert.match(payload.instructions, /Scenes 4–6\..*first attempt.*clue/);
  assert.match(payload.instructions, /Scenes 7–9\..*supplied trait/);
  assert.match(payload.instructions, /Scenes 10–11\..*goal in the ending/);
  const { preferences, characters } = JSON.parse(payload.input);
  for (const key of ["genres", "moods", "goals", "voice", "reader"])
    assert.deepEqual(preferences[key], sample()[key]);
  assert.deepEqual(preferences.places, sample().worlds);
  assert.match(characters[0].description, /Loves turtles/);
  assert.doesNotMatch(payload.input, /private.png|pixels/);
});

test("cover photos stay grouped by identity, with separate references for props and places", async (t) => {
  process.env.OPENAI_API_KEY = "offline-test";
  const input = sample();
  const file = (view) => new File([view], "private.jpg", { type: "image/jpeg" });
  Object.assign(input.cast[0], {
    photo: file("hero-front"),
    additionalPhotos: [file("hero-side"), file("hero-back")],
    photoNotes: "Round glasses",
    illustrationNotes: "A bright red shirt",
  });
  input.cast[1] = {
    ...newPerson(),
    name: "Bun",
    relationship: "Favorite stuffed toy",
    pronouns: "She / her",
    photo: file("bun-front"),
    additionalPhotos: [file("bun-side")],
    photoNotes: "Pink stitched ears",
  };
  input.detailPhotos = [
    { file: file("quilt"), label: "A quilt with yellow stars" },
    { file: file("porch"), label: "Green porch swing" },
  ];
  for (const kind of ["title", "story"]) {
    const form = previewForm(input, kind);
    assert.ok(Array.from(form.values()).every((value) => typeof value === "string"));
    assert.doesNotMatch(form.get("draft"), /private.jpg|hero-front|Black curls/);
    assert.match(form.get("draft"), /Round glasses/);
    assert.deepEqual(
      form.getAll("detailLabel"),
      input.detailPhotos.map((photo) => photo.label),
    );
  }
  const jpeg = await sharp({
    create: { width: 1024, height: 1024, channels: 3, background: "#ffefba" },
  })
    .jpeg()
    .toBuffer();
  const api = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [{ b64_json: jpeg.toString("base64") }] }),
  );
  const response = await request(previewForm(input, "cover"));
  assert.equal(response.status, 200);
  assert.equal(api.mock.callCount(), 1);
  const body = api.mock.calls[0].arguments[1].body;
  const prompt = body.get("prompt");
  assert.match(prompt, /Image 1 guides only the illustration medium/);
  assert.match(prompt, /Image 2 sets the drawing style ONLY/);
  assert.match(prompt, /Robin.*Round glasses.*Image 3.*Image 4, Image 5/);
  assert.match(prompt, /Robin.*Round glasses.*"illustrationNotes":"A bright red shirt".*Image 3/);
  assert.match(prompt, /override conflicting clothing/);
  assert.doesNotMatch(prompt, /Character 2 .*bright red shirt/);
  assert.match(
    prompt,
    /Bun.*Favorite stuffed toy.*Pink stitched ears.*She \/ her.*Image 6.*Image 7/,
  );
  assert.match(prompt, /exclude the holder/);
  assert.match(prompt, /Image 8.*A quilt with yellow stars/);
  assert.match(prompt, /Image 9.*Green porch swing/);
  assert.doesNotMatch(prompt, /private.jpg|Black curls/);
  const files = body.getAll("image[]").slice(2);
  assert.deepEqual(await Promise.all(files.map((f) => f.text())), [
    "hero-front",
    "hero-side",
    "hero-back",
    "bun-front",
    "bun-side",
    "quilt",
    "porch",
  ]);
  assert.ok(files.every((f) => !f.name.includes("private")));
});

test("reject extra, unassigned or unlabelled photos before calling the provider", async (t) => {
  process.env.OPENAI_API_KEY = "offline-test";
  const api = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected");
  });
  const photo = new File(["test"], "private.png", { type: "image/png" });
  for (const entries of [
    Array(6).fill(["photo0", photo]),
    [["photo3", photo]],
    [["detailPhoto", photo]],
    [
      ["detailLabel", " "],
      ["detailPhoto", photo],
    ],
    [["detailLabel", "Unmatched"]],
    Array(3)
      .fill([
        ["detailLabel", "Quilt"],
        ["detailPhoto", photo],
      ])
      .flat(),
  ]) {
    const data = previewForm(sample(), "cover");
    for (const [field, value] of entries) data.append(field, value);
    assert.equal((await request(data)).status, 400);
  }
  assert.equal(api.mock.callCount(), 0);
});

test("large reference sets fit the cover upload budget without changing identities or checkout files", async (t) => {
  const input = sample();
  const photo = (index) =>
    new File([String(index).padStart(2, "0"), new Uint8Array(400000)], "private.png", {
      type: "image/png",
    });
  input.cast = Array.from({ length: 4 }, (_, i) => ({
    ...newPerson(),
    name: "Cast " + i,
    photo: photo(3 * i),
    additionalPhotos: [photo(3 * i + 1), photo(3 * i + 2)],
  }));
  input.detailPhotos = [
    { file: photo(12), label: "Quilt" },
    { file: photo(13), label: "Kitchen" },
  ];
  const originals = input.cast[0].photo;
  const previous = {
    document: globalThis.document,
    createImageBitmap: globalThis.createImageBitmap,
  };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  globalThis.createImageBitmap = async (file) => ({
    tag: await file.slice(0, 2).text(),
    width: 2000,
    height: 1200,
    close() {},
  });
  globalThis.document = {
    createElement() {
      let tag;
      return {
        getContext: () => ({
          fillRect() {},
          drawImage(bitmap) {
            tag = bitmap.tag;
          },
        }),
        toBlob: (callback) => callback(new Blob([tag], { type: "image/jpeg" })),
      };
    },
  };
  const api = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(new Blob(["cover"], { type: "image/jpeg" })),
  );
  await requestPreview(input, "cover", new AbortController().signal);
  assert.equal(api.mock.callCount(), 1);
  const form = api.mock.calls[0].arguments[1].body;
  const files = Array.from(form.values()).filter((value) => typeof value !== "string");
  assert.ok(files.reduce((size, f) => size + f.size, 0) <= 4 * 1024 * 1024);
  for (let i = 0; i < 4; i++) {
    assert.deepEqual(
      await Promise.all(form.getAll("photo" + i).map((f) => f.text().then(Number))),
      [3 * i, 3 * i + 1, 3 * i + 2],
    );
  }
  assert.deepEqual(await Promise.all(form.getAll("detailPhoto").map((f) => f.text())), [
    "12",
    "13",
  ]);
  assert.equal(input.cast[0].photo, originals);
  assert.equal(input.cast[0].photo.type, "image/png");
});

test("every gallery choice has an illustration matching the card size", async () => {
  for (const [sheet, choices] of Object.entries({
    genre: genres,
    style: styles,
    world: settings,
  })) {
    assert.equal(choices.length, 12);
    for (const [i, name] of choices.entries()) {
      const { format, width, height } = await sharp(
        "public/storybloom/wizard/" + sheet + "-" + i + ".webp",
      ).metadata();
      assert.deepEqual([format, width, height], ["webp", 716, 354], name);
    }
  }
});

test("cover requests use the new style reference and give all heroes equal weight", async (t) => {
  process.env.OPENAI_API_KEY = "offline-test";
  const plan = {
    ...sample(),
    genres: ["Time travel", "Friendship"],
    worlds: ["Treehouse", "Dinosaur valley"],
    style: "Needle felt",
    moods: ["Dreamy"],
    voice: "Sound effects",
  };
  plan.cast[1].role = "main";
  plan.cast.push({ ...newPerson(), name: "Wren" });
  const jpeg = await sharp({
    create: { width: 1024, height: 1024, channels: 3, background: "#ffefba" },
  })
    .jpeg()
    .toBuffer();
  const api = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [{ b64_json: jpeg.toString("base64") }] }),
  );
  assert.equal((await request(previewForm(plan, "cover"))).status, 200);
  const body = api.mock.calls[0].arguments[1].body;
  const prompt = body.get("prompt");
  assert.match(prompt, /every hero equal visual prominence/);
  assert.match(prompt, /Socks.*"role":"hero"/);
  assert.match(prompt, /Wren.*"role":"companion"/);
  assert.match(prompt, /wool miniature/);
  assert.match(prompt, /Treehouse.*Dinosaur valley/);
  assert.deepEqual(
    Buffer.from(await body.getAll("image[]")[0].arrayBuffer()),
    await readFile("public/storybloom/wizard/style-7.webp"),
  );
});

test("the title request uses a short alternate in one call and ignores a hidden mood", async (t) => {
  process.env.OPENAI_API_KEY = "offline-test";
  const input = { ...sample(), ownMood: "unused mood" };
  let title;
  const api = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      status: "completed",
      output: [
        {
          type: "message",
          content: [
            { type: "output_text", text: JSON.stringify({ title, alternate: "The Red Kite" }) },
          ],
        },
      ],
    }),
  );
  for (title of [
    "Kite Day, Hooray!",
    "Robin and the Red Kite of Cloud Castle",
    "A Windy Day",
    "An Extraordinarily Long-Winded Kite Adventure",
  ]) {
    const response = await request(previewForm(input, "title"));
    assert.deepEqual(await response.json(), { title: "The Red Kite" });
  }
  assert.equal(api.mock.callCount(), 4);
  assert.doesNotMatch(api.mock.calls[0].arguments[1].body, /unused mood/);
});

test("watercolor references steer identity while the medium drives the character design", async (t) => {
  process.env.OPENAI_API_KEY = "offline-test";
  const plan = {
    ...sample(),
    style: "Watercolor",
    moods: ["My own idea", "Cozy"],
    ownMood: "Quiet wonder",
  };
  const jpg = await sharp({
    create: { width: 1024, height: 1024, channels: 3, background: "#fff" },
  })
    .jpeg()
    .toBuffer();
  plan.cast[0].photo = new File([jpg], "hero.jpg", { type: "image/jpeg" });
  const api = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [{ b64_json: jpg.toString("base64") }] }),
  );
  assert.equal((await request(previewForm(plan, "cover"))).status, 200);
  const prompt = api.mock.calls[0].arguments[1].body.get("prompt");
  assert.match(prompt, /cartoon from scratch/);
  assert.match(prompt, /main view anchors likeness.*jawline.*hairline.*facial hair/i);
  assert.match(prompt, /transparent color/);
  assert.match(prompt, /Quiet wonder.*Cozy/);
  assert.doesNotMatch(
    prompt,
    /tiny dot or curved eyes|takes priority over photographic likeness|My own idea/,
  );
});

test("a stalled local story returns a retry message without repeating the generation", async (t) => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  process.env.OPENAI_API_KEY = "offline-test";
  t.after(() => {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  });
  const server = new AbortController();
  const timeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, "timeout", (ms) => (ms === 120_000 ? server.signal : timeout(ms)));
  const api = t.mock.method(globalThis, "fetch", async (_, { signal }) => {
    server.abort(new DOMException("Deadline", "TimeoutError"));
    signal.throwIfAborted();
  });
  const result = await request(previewForm(sample(), "story"));
  assert.equal(result.status, 504);
  assert.match((await result.json()).error, /too long.*try again/i);
  assert.equal(api.mock.callCount(), 1);
});

test("stop waiting and the browser deadline both interrupt a pending story", async (t) => {
  const deadline = new AbortController();
  t.mock.method(AbortSignal, "timeout", (ms) => {
    assert.equal(ms, 260_000);
    return deadline.signal;
  });
  t.mock.method(
    globalThis,
    "fetch",
    async (_, { signal }) =>
      new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      }),
  );
  const stop = new AbortController();
  const stopped = requestPreview(sample(), "story", stop.signal);
  stop.abort();
  await assert.rejects(stopped, { name: "AbortError" });
  const waiting = requestPreview(sample(), "story", new AbortController().signal);
  deadline.abort(new DOMException("Deadline", "TimeoutError"));
  await assert.rejects(waiting, { name: "TimeoutError" });
});

test("signed title suggestions save both replies before returning, and stale requests use no credits", async (t) => {
  const { ConvexHttpClient } = await import("convex/browser");
  const { getFunctionName } = await import("convex/server");
  process.env.OPENAI_API_KEY = "offline-test";
  const before = process.env.NEXT_PUBLIC_CONVEX_URL;
  t.after(() => {
    if (before === undefined) delete process.env.NEXT_PUBLIC_CONVEX_URL;
    else process.env.NEXT_PUBLIC_CONVEX_URL = before;
  });
  process.env.NEXT_PUBLIC_CONVEX_URL = "http://127.0.0.1:3240";
  const key = crypto.randomUUID();
  const headers = {
    "X-StoryBloom-Draft": key,
    "X-StoryBloom-Version": "4",
    authorization: "Bearer local-test-token",
  };
  t.mock.method(ConvexHttpClient.prototype, "query", async (fn, args) => {
    assert.equal(getFunctionName(fn), "drafts:open");
    assert.equal(args.key, key);
    return { version: 4 };
  });
  const suggestions = { title: "One Windy Wish", alternate: "The Kite Hunt" };
  const saved = t.mock.method(ConvexHttpClient.prototype, "action", async (fn, args) => {
    assert.equal(getFunctionName(fn), "drafts:savePreview");
    assert.equal(args.kind, "title");
    assert.equal(args.version, 4);
    assert.equal(args.key, key);
    assert.deepEqual(JSON.parse(args.output), suggestions);
    assert.doesNotMatch(JSON.stringify(args), /local-test-token|private notes/);
    return 5;
  });
  const calls = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.ok(url.endsWith("/responses"));
    assert.doesNotMatch(JSON.stringify(init.headers), /local-test-token/);
    return Response.json({
      status: "completed",
      output: [
        { type: "message", content: [{ type: "output_text", text: JSON.stringify(suggestions) }] },
      ],
    });
  });
  const authRequest = () => request(previewForm(sample(), "title"), undefined, headers);
  const response = await authRequest();
  assert.equal(response.headers.get("X-StoryBloom-Version"), "5");
  assert.deepEqual(await response.json(), { title: suggestions.title });
  headers["X-StoryBloom-Version"] = "3";
  assert.equal((await authRequest()).status, 409);
  assert.equal(saved.mock.callCount(), 1);
  assert.equal(calls.mock.callCount(), 1);
});

test("the comparison shows review while the editor is still working and only returns edited text", async (t) => {
  development(t);
  const editor = Promise.withResolvers();
  const order = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "/api/book-preview") {
      assert.equal(init.headers.Accept, "application/x-ndjson");
      return request(init.body, undefined, Object.fromEntries(new Headers(init.headers)));
    }
    const name = JSON.parse(init.body).text.format.name;
    order.push(name);
    if (name === "picture_book") return storyResponse(kiteStory());
    return editor.promise;
  });
  const result = await requestPreview(
    sample(),
    "story",
    new AbortController().signal,
    undefined,
    () => {
      order.push("review shown");
      editor.resolve(
        storyResponse(
          review(kiteStory(), {
            sceneNumber: 1,
            rightText: "What’s in that tree?",
            imagePrompt: "Robin discovers a kite high in the tree.",
          }),
        ),
      );
    },
  );
  assert.deepEqual(order, ["picture_book", "picture_book_review", "review shown"]);
  assert.equal(result.manuscript[1], "What’s in that tree?");
  assert.equal(result.pictures[0].text, result.manuscript[1]);
});

test("the comparison handles split UTF-8 chunks and reports interrupted reviews", async (t) => {
  const header = { "Content-Type": "application/x-ndjson" };
  const stream = (body) =>
    new Response(
      new ReadableStream({
        start(controller) {
          for (const byte of new TextEncoder().encode(body))
            controller.enqueue(Uint8Array.of(byte));
          controller.close();
        },
      }),
      { headers: header },
    );
  const event = (data) => JSON.stringify(data) + "\n";
  const start = event({ stage: "review" });
  const call = t.mock.method(globalThis, "fetch", async () => stream(start));
  let reviews = 0;
  const attempt = () =>
    requestPreview(sample(), "story", new AbortController().signal, undefined, () => reviews++);
  await assert.rejects(attempt(), /connection closed/);
  call.mock.mockImplementationOnce(async () =>
    stream(start + event({ stage: "complete", error: "We couldn’t finish." })),
  );
  await assert.rejects(attempt(), /We couldn’t finish/);
  const manuscript = Array(22).fill("Good night, moon 🌙");
  call.mock.mockImplementationOnce(async () =>
    stream(start + event({ stage: "complete", manuscript })),
  );
  assert.deepEqual((await attempt()).manuscript, manuscript);
  assert.equal(reviews, 3);
});

test("a local editorial timeout keeps the writer's draft private and scoped to its retry key", async (t) => {
  development(t);
  const calls = [];
  const deadline = new AbortController();
  const timeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, "timeout", (ms) =>
    calls.length === 1 ? deadline.signal : timeout(ms),
  );
  t.mock.method(globalThis, "fetch", async (_, init) => {
    const name = JSON.parse(init.body).text.format.name;
    calls.push(name);
    if (calls.length === 2) {
      deadline.abort(new DOMException("Deadline", "TimeoutError"));
      init.signal.throwIfAborted();
    }
    return storyResponse(name === "picture_book" ? kiteStory() : review(kiteStory()));
  });
  const key = crypto.randomUUID();
  const attempt = (token) =>
    request(previewForm(sample(), "story"), undefined, { "x-storybloom-retry": token });
  const first = await attempt(key);
  assert.equal(first.status, 504);
  const result = await first.json();
  assert.match(result.error, /editorial review/);
  assert.equal(result.manuscript, undefined);
  assert.equal((await attempt(crypto.randomUUID())).status, 200);
  assert.equal((await attempt(key)).status, 200);
  assert.deepEqual(calls, [
    "picture_book",
    "picture_book_review",
    "picture_book",
    "picture_book_review",
    "picture_book_review",
  ]);
});

test("signed comparisons save the writer before review and archive both exchanges after retry", async (t) => {
  development(t);
  const { ConvexHttpClient } = await import("convex/browser");
  const { getFunctionName } = await import("convex/server");
  const before = process.env.NEXT_PUBLIC_CONVEX_URL;
  t.after(() => {
    if (before === undefined) delete process.env.NEXT_PUBLIC_CONVEX_URL;
    else process.env.NEXT_PUBLIC_CONVEX_URL = before;
  });
  process.env.NEXT_PUBLIC_CONVEX_URL = "http://127.0.0.1:3240";
  const key = crypto.randomUUID();
  const headers = {
    "X-StoryBloom-Draft": key,
    "X-StoryBloom-Version": "4",
    "X-StoryBloom-Comparison": "1",
    authorization: "Bearer local-test-token",
  };
  let pendingStory;
  t.mock.method(ConvexHttpClient.prototype, "query", async (fn, args) => {
    assert.equal(getFunctionName(fn), "drafts:open");
    assert.deepEqual(args, { key, reviewForComparison: true });
    return { version: 4, pendingStory };
  });
  t.mock.method(ConvexHttpClient.prototype, "mutation", async (fn, args) => {
    assert.equal(getFunctionName(fn), "drafts:beginReview");
    assert.equal(args.comparison, true);
    assert.equal(args.key, key);
    assert.equal(args.version, 4);
    pendingStory = args.draft;
  });
  const change = review(kiteStory(), {
    sceneNumber: 1,
    rightText: "Look at those paws!",
    imagePrompt: "Robin peers at a ribbon tangled in Socks’ paws.",
  });
  const saved = t.mock.method(ConvexHttpClient.prototype, "action", async (fn, args) => {
    assert.equal(getFunctionName(fn), "drafts:savePreview");
    assert.equal(args.kind, "story");
    assert.equal(args.comparison, true);
    assert.equal(args.version, 4);
    assert.equal(args.key, key);
    const { writer, editor } = JSON.parse(args.output);
    assert.deepEqual(writer, kiteStory());
    assert.deepEqual(editor.input.brief, JSON.parse(args.input));
    assert.deepEqual(editor.output, change);
    assert.equal(args.manuscript[1], change.scenes[0].rightText);
    assert.equal(args.pictures[0].picture, change.scenes[0].imagePrompt);
    assert.doesNotMatch(JSON.stringify(args), /local-test-token|private notes/);
    return 5;
  });
  let reviews = 0;
  const calls = t.mock.method(globalThis, "fetch", async (_, init) => {
    if (JSON.parse(init.body).text.format.name === "picture_book")
      return storyResponse(kiteStory());
    assert.deepEqual(JSON.parse(pendingStory.output), kiteStory());
    if (++reviews === 1) return storyResponse({ ready: false, scenes: [] });
    return storyResponse(change);
  });
  const attempt = () => request(previewForm(sample(), "story"), undefined, headers);
  assert.equal((await attempt()).status, 502);
  assert.equal(saved.mock.callCount(), 0);
  const response = await attempt();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("X-StoryBloom-Version"), "5");
  assert.equal(saved.mock.callCount(), 1);
  assert.equal(calls.mock.callCount(), 3);
  assert.deepEqual(Object.keys(await response.json()).sort(), ["manuscript", "pictures"]);
});
