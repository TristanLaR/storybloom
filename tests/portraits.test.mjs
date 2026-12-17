import { test } from "node:test";
import assert from "node:assert/strict";
import { getFunctionName } from "convex/server";
import sharp from "sharp";
import { paintPortrait } from "../convex/ai/actions";
import { claimPortrait, finishPortrait } from "../convex/characters/internalMutations";
import {
  deleteCharacterTemplate,
  editTemplateDetails,
  requestPortrait,
  saveTemplate,
  storeTemplate,
} from "../convex/characters/mutations";
import {
  newPlan,
  newPerson,
  stepProblem,
  hasPlanContent,
} from "../src/components/wizard/planner/plan";

process.env.OPENAI_API_KEY = "offline-test";

const details = {
  name: "TestReader",
  description: "Likes making kites",
  appearance: "Red glasses",
  age: "5",
  pronouns: "She / her",
};
function setup() {
  const jobs = [];
  const files = new Map();
  const docs = new Map([
    ["owner", { _id: "owner" }],
    ["other", { _id: "other" }],
  ]);
  const handlers = {
    "characters/mutations:storeTemplate": storeTemplate,
    "characters/internalMutations:claimPortrait": claimPortrait,
    "characters/internalMutations:finishPortrait": finishPortrait,
  };
  let serial = 0;
  const ctx = {
    auth: { getUserIdentity: async () => ({ subject: "owner" }) },
    db: {
      get: async (id) => docs.get(id) ?? null,
      patch: async (id, patch) => docs.set(id, { ...docs.get(id), ...patch }),
      delete: async (id) => docs.delete(id),
      insert: async (table, data) => {
        const _id = table + ++serial;
        docs.set(_id, { _id, ...data });
        return _id;
      },
      query: () => ({
        withIndex: (_, build) => {
          let rows = [...docs.values()];
          build({
            eq(key, value) {
              rows = rows.filter((r) => r[key] === value);
              return this;
            },
          });
          return { first: async () => rows[0], collect: async () => rows };
        },
      }),
    },
    storage: {
      get: async (id) => files.get(id),
      store: async (blob) => {
        const id = "file" + ++serial;
        files.set(id, blob);
        return id;
      },
      delete: async (id) => files.delete(id),
    },
    scheduler: {
      runAfter: async (delay, ref, args) => jobs.push({ delay, name: getFunctionName(ref), args }),
    },
    runMutation: (ref, args) => handlers[getFunctionName(ref)]._handler(ctx, args),
  };
  return { ctx, jobs, docs, files };
}

test("five ordered views make one portrait, with duplicate saves, workers and text edits all safe", async (t) => {
  const { ctx, jobs, docs, files } = setup();
  const bytes = await sharp({
    create: { width: 1024, height: 1024, channels: 3, background: "#ffc655" },
  })
    .jpeg()
    .toBuffer();
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, { body }) => {
    requests.push({ url, body });
    return Response.json({ data: [{ b64_json: bytes.toString("base64") }] });
  });
  const photos = Array.from({ length: 5 }, (_, i) => ({
    type: "image/jpeg",
    bytes: new Uint8Array([255, 216, 255, i]).buffer,
  }));
  const input = {
    ...details,
    photos,
    paint: true,
    draftKey: "draft-1",
    illustrationNotes: " Red shirt ",
  };
  const templateId = await saveTemplate._handler(ctx, input);
  const saved = () => docs.get(templateId);
  const original = saved().photoIds;
  assert.equal(await saveTemplate._handler(ctx, input), templateId);
  await requestPortrait._handler(ctx, { templateId });
  assert.equal(files.size, 5);
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].name, "ai/actions:paintPortrait");
  assert.equal(jobs[1].name, "characters/internalMutations:finishPortrait");
  await paintPortrait._handler(ctx, jobs[0].args);
  await paintPortrait._handler(ctx, jobs[0].args);
  assert.equal(requests.length, 1);
  const [{ url, body }] = requests;
  assert.match(url, /images\/edits$/);
  assert.equal(body.get("size"), "1024x1024");
  assert.match(body.get("prompt"), /watercolor/i);
  assert.match(body.get("prompt"), /Red glasses/);
  assert.match(body.get("prompt"), /"illustrationNotes":"Red shirt"/);
  assert.match(body.get("prompt"), /override conflicting clothing/);
  assert.match(body.get("prompt"), /Image 1 sets the drawing style ONLY/);
  assert.match(body.get("prompt"), /Main identity for "TestReader" is Image 2/);
  assert.match(body.get("prompt"), /cartoon proportions/);
  assert.match(body.get("prompt"), /"age":"5","pronouns":"She \/ her"/);
  assert.doesNotMatch(body.get("prompt"), /draft-1|templateId|userId|photoIds/);
  const [style, ...views] = body.getAll("image[]");
  assert.equal(style.type, "image/webp");
  assert.equal((await sharp(await style.arrayBuffer()).metadata()).format, "webp");
  assert.deepEqual(
    await Promise.all(views.map(async (f) => new Uint8Array(await f.arrayBuffer())[3])),
    [0, 1, 2, 3, 4],
  );
  const id = saved().portraitId;
  assert.equal(files.get(id).size, bytes.length);
  await finishPortrait._handler(ctx, jobs[1].args);
  await editTemplateDetails._handler(ctx, {
    ...details,
    templateId,
    age: "6",
    name: "Renamed",
    illustrationNotes: "Yellow cap",
  });
  assert.equal(saved().illustrationNotes, "Yellow cap");
  assert.doesNotMatch(
    editTemplateDetails.exportArgs(),
    /photos|photoIds|portraitId|draftKey|paint/,
  );
  assert.equal(saved().age, "6");
  assert.equal(saved().name, "Renamed");
  assert.deepEqual(saved().photoIds, original);
  assert.equal(saved().portraitId, id);
  await requestPortrait._handler(ctx, { templateId });
  assert.equal(jobs.length, 2);
  await deleteCharacterTemplate._handler(ctx, { templateId });
  assert.equal(files.size, 0);
});

test("description-only generation never retries automatically and a stale completion cannot replace a new attempt", async (t) => {
  const { ctx, jobs, docs, files } = setup();
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(url);
    return new Response("", { status: 503 });
  });
  const templateId = await saveTemplate._handler(ctx, { ...details, photos: [], paint: false });
  assert.equal(jobs.length, 0);
  await requestPortrait._handler(ctx, { templateId });
  await paintPortrait._handler(ctx, jobs[0].args);
  assert.equal(docs.get(templateId).portraitStatus, "failed");
  // The bundled drawing guide is still present for description-only portraits.
  assert.deepEqual(requests, ["https://api.openai.com/v1/images/edits"]);
  assert.equal(jobs.length, 2);
  await requestPortrait._handler(ctx, { templateId });
  assert.equal(jobs[2].args.attempt, 2);
  const portraitId = await ctx.storage.store(new Blob(["late"]));
  await finishPortrait._handler(ctx, { ...jobs[0].args, portraitId });
  assert.equal(files.size, 0);
  assert.equal(docs.get(templateId).portraitStatus, "queued");
  await deleteCharacterTemplate._handler(ctx, { templateId });
  await paintPortrait._handler(ctx, jobs[2].args);
  assert.equal(requests.length, 1);
});

test("name-only characters are free, ownership is enforced, and invalid inputs create no files", async () => {
  const { ctx, jobs, files } = setup();
  const input = { ...details, appearance: "", photos: [], paint: true };
  const templateId = await saveTemplate._handler(ctx, input);
  await requestPortrait._handler(ctx, { templateId });
  assert.equal(jobs.length, 0);
  for (const changes of [
    { age: "123" },
    { age: "-1" },
    { pronouns: "unknown" },
    { illustrationNotes: "x".repeat(201) },
    { photos: Array(6).fill({}) },
  ]) {
    await assert.rejects(
      saveTemplate._handler(ctx, { ...input, ...changes }),
      /Check your character/,
    );
  }
  assert.equal(files.size, 0);
  ctx.auth.getUserIdentity = async () => ({ subject: "other" });
  await assert.rejects(requestPortrait._handler(ctx, { templateId }), /unavailable/);
  await assert.rejects(
    editTemplateDetails._handler(ctx, { templateId, ...details }),
    /unavailable/,
  );
  await assert.rejects(deleteCharacterTemplate._handler(ctx, { templateId }), /unavailable/);
});

test("pre-filled drafts can resume and character photos share the book limit with story details", () => {
  const plan = newPlan();
  assert.equal(hasPlanContent(plan, 0), false);
  plan.genres = ["Adventure"];
  assert.equal(hasPlanContent(plan, 0), true);
  plan.age = "5";
  const photo = new File(["test"], "test.jpg", { type: "image/jpeg" });
  plan.cast = ["A", "B", "C"].map((name) => ({
    ...newPerson(),
    name,
    photo,
    additionalPhotos: Array(4).fill(photo),
  }));
  assert.match(stepProblem(plan, 1).message, /14/);
  plan.cast[2].additionalPhotos.pop();
  assert.equal(stepProblem(plan, 1), undefined);
  plan.goals = ["Just for fun"];
  plan.moods = ["Cozy"];
  plan.detailPhotos = [{ file: photo, label: "Treehouse" }];
  assert.equal(stepProblem(plan, 3).field, "photos");
  plan.cast[2].additionalPhotos.pop();
  assert.equal(stepProblem(plan, 3), undefined);
});

test("an older portrait needs an explicit restyle and stays available until its replacement succeeds", async () => {
  const { ctx, docs, files, jobs } = setup();
  const templateId = await saveTemplate._handler(ctx, { ...details, photos: [] });
  const original = await ctx.storage.store(new Blob(["original"]));
  await ctx.db.patch(templateId, { portraitId: original });
  await requestPortrait._handler(ctx, { templateId });
  assert.equal(jobs.length, 0);
  const restyle = () => requestPortrait._handler(ctx, { templateId, restyle: true });
  await restyle();
  await restyle();
  assert.equal(jobs.length, 2);
  const first = jobs[0].args;
  assert.ok(await claimPortrait._handler(ctx, first));
  await finishPortrait._handler(ctx, first);
  assert.equal(docs.get(templateId).portraitId, original);
  assert.ok(files.has(original));
  await restyle();
  const second = jobs[2].args;
  assert.ok(await claimPortrait._handler(ctx, second));
  const updated = await ctx.storage.store(new Blob(["cartoon"]));
  await finishPortrait._handler(ctx, { ...second, portraitId: updated });
  assert.equal(docs.get(templateId).portraitId, updated);
  assert.ok(files.has(original));
  assert.deepEqual(
    [...docs.values()].filter((d) => d.kind === "portrait").map((d) => d.images[0]),
    [original, updated],
  );
  assert.ok(files.has(updated));
  await finishPortrait._handler(ctx, second);
  await restyle();
  assert.equal(jobs.length, 4);
  assert.equal(docs.get(templateId).portraitStyle, "storybook-solo");
  assert.equal(docs.get(templateId).portraitId, updated);
});

test("a mixed photo targets the named stuffy and allows one explicit correction of an older portrait", async (t) => {
  const { ctx, docs, files, jobs } = setup();
  const templateId = await saveTemplate._handler(ctx, {
    name: "Pink Bunny",
    appearance: "Pink bunny stuffy",
    description: "Loves to be snuggled",
    relationship: "Favorite toy",
    pronouns: "She / her",
    photos: [{ type: "image/jpeg", bytes: new Uint8Array([255, 216, 255, 1]).buffer }],
  });
  const original = await ctx.storage.store(new Blob(["old cartoon"]));
  await ctx.db.patch(templateId, { portraitId: original, portraitStyle: "storybook" });
  await requestPortrait._handler(ctx, { templateId });
  assert.equal(jobs.length, 0);
  const correct = () => requestPortrait._handler(ctx, { templateId, restyle: true });
  await correct();
  await correct();
  assert.equal(jobs.length, 2);
  assert.ok(files.has(original));
  const jpeg = await sharp({
    create: { width: 1024, height: 1024, channels: 3, background: "#ff99cc" },
  })
    .jpeg()
    .toBuffer();
  const api = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [{ b64_json: jpeg.toString("base64") }] }),
  );
  await paintPortrait._handler(ctx, jobs[0].args);
  assert.equal(api.mock.callCount(), 1);
  const body = api.mock.calls[0].arguments[1].body;
  const prompt = body.get("prompt");
  assert.match(
    prompt,
    /Pink Bunny.*Favorite toy.*Pink bunny stuffy.*Loves to be snuggled.*She \/ her/,
  );
  assert.match(prompt, /Main identity for "Pink Bunny" is Image 2/);
  assert.match(prompt, /solo portrait of "Pink Bunny"/);
  assert.match(prompt, /No person, hands or human face/);
  assert.doesNotMatch(prompt, /"Subject"|Lennon/);
  assert.equal(body.getAll("image[]").length, 2);
  assert.equal(docs.get(templateId).portraitStyle, "storybook-solo");
  assert.ok(files.has(original));
  const versions = [...docs.values()].filter(
    (d) => d.templateId === templateId && d.kind === "portrait",
  );
  assert.deepEqual(
    versions.map((d) => d.images[0]),
    [original, docs.get(templateId).portraitId],
  );
  await correct();
  assert.equal(jobs.length, 2);
});
