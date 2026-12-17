import { test } from "node:test";
import assert from "node:assert/strict";
import {
  beginReview,
  open,
  save,
  finishPreview,
  savePreview,
  remove,
  history,
} from "../convex/drafts";
import { draftWriter } from "../src/components/wizard/planner/draft-sync";
import { previewForm } from "../src/components/wizard/planner/preview-request";
import {
  draftText,
  newPlan,
  readDraft,
  editorStep,
  readers,
} from "../src/components/wizard/planner/plan";
import { scenePages } from "../convex/lib/bookLayout";

const key = crypto.randomUUID();
const lines = (phrase) =>
  Array.from({ length: scenePages }, (_, i) => (i % 2 ? phrase + " " + i : ""));
function story() {
  const plan = newPlan();
  Object.assign(plan, {
    agreed: true,
    title: "The Red Kite",
    genres: ["Adventure"],
    worlds: ["At home"],
    age: "5",
    goals: ["Build confidence"],
    moods: ["Cozy"],
    reader: readers[0],
    voice: "Rhyming",
    style: "Watercolor",
    manuscript: lines("Original"),
    alternateManuscript: lines("Revision"),
  });
  Object.assign(plan.cast[0], {
    name: "Robin",
    restorePhotos: true,
    templateId: "robin",
    photo: new File(["private"], "private.jpg"),
  });
  return plan;
}

function setup() {
  const db = new Map(),
    images = new Map();
  let counter = 0;
  const as = (owner) => {
    const ctx = {
      auth: { getUserIdentity: async () => (owner ? { subject: owner } : null) },
      db: {
        get: async (id) => db.get(id) ?? { _id: id },
        insert: async (table, fields) => {
          const _id = table + ++counter;
          db.set(_id, { ...fields, _id });
          return _id;
        },
        patch: async (id, fields) => Object.assign(db.get(id), fields),
        delete: async (id) => db.delete(id),
        query: (table) => ({
          withIndex: (_, build) => {
            let rows = Array.from(db.values()).filter((r) => r._id.startsWith(table));
            build({
              eq(key, value) {
                rows = rows.filter((r) => r[key] === value);
                return this;
              },
            });
            return {
              unique: async () => rows[0] ?? null,
              collect: async () => rows,
              order: () => ({ paginate: async () => ({ page: rows }) }),
            };
          },
        }),
      },
      storage: {
        store: async (blob) => {
          const id = "image" + ++counter;
          images.set(id, blob);
          return id;
        },
        getUrl: async (id) => "stored/" + id,
        delete: async (id) => images.delete(id),
      },
      runMutation: async (_, args) => finishPreview._handler(ctx, args),
    };
    return ctx;
  };
  return { as, images };
}
const request = { key, comparison: false, input: "brief", version: 1 };
const cover = { ...request, kind: "cover", jpeg: new Uint8Array([255, 216, 255, 217]).buffer };

test("a saved preview restores both drafts and the cover for the owner alone after the tab disappears", async () => {
  const { as, images } = setup(),
    owner = as("one"),
    other = as("two");
  const plan = story();
  const args = {
    key,
    version: 0,
    clearCover: true,
    data: draftText(
      {
        ...plan,
        account: { owner: "two", key },
        accountCoverUrl: "secret",
        draftCoverId: crypto.randomUUID(),
      },
      5,
    ),
  };
  assert.equal(await save._handler(owner, args), 1);
  assert.equal(await save._handler(owner, args), 1);
  assert.equal(await savePreview._handler(owner, cover), 2);
  assert.equal(await open._handler(other, { key }), null);
  assert.equal(await open._handler(as(null), { key }), null);
  await assert.rejects(remove._handler(other, { key }));
  await assert.rejects(savePreview._handler(other, cover));
  assert.equal(images.size, 1);
  const remote = await open._handler(owner, { key });
  assert.match(remote.coverUrl, /^stored/);
  assert.doesNotMatch(remote.data, /account|secret|draftCoverId|private.jpg/);
  const loaded = readDraft(remote.data);
  assert.equal(loaded.step, editorStep - 1);
  assert.deepEqual(loaded.plan.manuscript, plan.manuscript);
  assert.deepEqual(loaded.plan.alternateManuscript, plan.alternateManuscript);
  assert.equal(loaded.plan.cast[0].templateId, "robin");
  assert.equal((await history._handler(owner, {})).page.length, 3);
  assert.equal((await history._handler(other, {})).page.length, 0);
  await remove._handler(owner, { key });
  assert.equal(images.size, 0);
  assert.equal((await history._handler(owner, {})).page.length, 0);
});

test("new stories keep cover art, late results stay in history, stale tabs cannot replace the draft", async () => {
  const { as } = setup(),
    ctx = as("one");
  const args = { key, version: 0, data: draftText(story(), 5), clearCover: true };
  await save._handler(ctx, args);
  await savePreview._handler(ctx, cover);
  const before = await open._handler(ctx, { key });
  const alternate = lines("A new idea");
  assert.equal(
    await savePreview._handler(ctx, {
      ...request,
      version: 2,
      kind: "story",
      manuscript: alternate,
      comparison: true,
    }),
    3,
  );
  assert.equal(await savePreview._handler(ctx, cover), -1);
  const fresh = await open._handler(ctx, { key });
  assert.equal(fresh.coverUrl, before.coverUrl);
  assert.deepEqual(readDraft(fresh.data).plan.alternateManuscript, alternate);
  assert.equal(readDraft(fresh.data).step, editorStep);
  await assert.rejects(save._handler(ctx, args), /another tab/);
  assert.equal((await history._handler(ctx, {})).page.length, 5);
});

test("the preview waits for account writes and does not reupload a saved image", async () => {
  const versions = [],
    statuses = [];
  const writer = draftWriter(
    { owner: "one", key },
    0,
    async ({ version }) => {
      versions.push(version);
      return version + 1;
    },
    async () => assert.fail(),
    (status) => statuses.push(status),
  );
  const plan = story();
  writer.enqueue(plan, 4, "");
  writer.enqueue(plan, 5, "");
  const sync = await writer.prepare("token", false);
  assert.equal(sync.headers["X-StoryBloom-Version"], "1");
  sync.complete(2, { kind: "cover", input: "brief" });
  writer.enqueue(plan, 6, "blob:art");
  assert.equal(await writer.flush(), 3);
  assert.deepEqual(versions, [0, 2]);
  assert.equal(statuses.at(-1), "saved");
});

test("failure to save blocks billing and a retry saves the existing work", async () => {
  let blocked = true;
  const writer = draftWriter(
    { owner: "one", key },
    0,
    async () => {
      if (blocked) throw new Error("Offline");
      return 1;
    },
    async () => assert.fail(),
    () => {},
  );
  const plan = story();
  writer.enqueue(plan, 5, "");
  await assert.rejects(writer.prepare("token", false), /save this draft/);
  blocked = false;
  writer.enqueue(plan, 5, "");
  assert.equal(await writer.flush(), 1);
});

test("if the server cannot archive a result, retry storage without running the model again", async () => {
  const versions = [],
    archive = [];
  const writer = draftWriter(
    { owner: "one", key },
    1,
    async ({ version }) => {
      versions.push(version);
      return version + 1;
    },
    async (result) => {
      archive.push(result);
      return 2;
    },
    () => {},
  );
  const request = await writer.prepare("session-token", false);
  request.complete(0, { kind: "cover", input: "brief", jpeg: cover.jpeg });
  writer.enqueue(story(), 6, "blob:cover");
  assert.equal(await writer.flush(), 3);
  assert.deepEqual(versions, [2]);
  assert.deepEqual(archive, [cover]);
});

test("opening a different page in a second tab doesn't invalidate the first writer", async () => {
  const ctx = setup().as("one");
  const plan = story();
  const persist = (step) =>
    save._handler(ctx, { key, version: 1, data: draftText(plan, step), clearCover: false });
  await save._handler(ctx, { key, version: 0, data: draftText(plan, 5), clearCover: true });
  assert.equal(await persist(editorStep), 1);
  assert.equal(await persist(editorStep - 1), 1);
  plan.details = "Look for a blue kite";
  assert.equal(await persist(5), 2);
});

test("the saved story keeps its pictures with their original lines, out of later preview requests", async () => {
  const { as } = setup();
  const ctx = as("one");
  const plan = story();
  await save._handler(ctx, { key, version: 0, data: draftText(plan, 5), clearCover: true });
  const manuscript = lines("A kite");
  const pictures = Array.from({ length: 11 }, (_, i) => ({
    text: manuscript[2 * i + 1],
    picture: "Private scene " + i,
  }));
  const result = { ...request, kind: "story", manuscript, pictures };
  await assert.rejects(
    savePreview._handler(ctx, { ...result, pictures: pictures.toReversed() }),
    /Invalid scene/,
  );
  await savePreview._handler(ctx, result);
  const saved = readDraft((await open._handler(ctx, { key })).data).plan;
  assert.deepEqual(saved.pictures, pictures);
  assert.doesNotMatch(draftText(saved, 5, true), /Private scene/);
});

test("a third draft keeps the original cover, brief and both prior versions after reopening", async () => {
  const { as, images } = setup();
  const owner = as("one");
  const plan = story();
  await save._handler(owner, {
    key,
    version: 0,
    data: draftText(plan, editorStep),
    clearCover: true,
  });
  await savePreview._handler(owner, cover);
  const before = await open._handler(owner, { key });
  const manuscript = lines("Reviewed");
  const pictures = manuscript
    .filter(Boolean)
    .map((text) => ({ text, picture: "New art for " + text }));
  await savePreview._handler(owner, {
    ...request,
    kind: "story",
    version: 2,
    comparison: true,
    manuscript,
    pictures,
  });
  const after = await open._handler(owner, { key });
  const { plan: reopened, step } = readDraft(after.data);
  assert.equal(step, editorStep);
  assert.equal(after.coverUrl, before.coverUrl);
  assert.equal(images.size, 1);
  assert.deepEqual(reopened, {
    ...readDraft(before.data).plan,
    previousComparisons: [plan.alternateManuscript],
    alternateManuscript: manuscript,
    alternatePictures: pictures,
  });
  assert.equal(
    previewForm(reopened, "story").get("draft"),
    previewForm(readDraft(before.data).plan, "story").get("draft"),
  );
  assert.doesNotMatch(
    previewForm(reopened, "story").get("draft"),
    /Original|Revision|Reviewed|New art/,
  );
});

test("unfinished review is private, versioned and separate from a saved story and cover", async () => {
  const { as } = setup();
  const owner = as("one");
  const other = as("two");
  const data = draftText(story(), 5);
  await save._handler(owner, { key, version: 0, data, clearCover: true });
  await savePreview._handler(owner, cover);
  const pending = { input: "brief", output: "unfinished" };
  const args = { key, comparison: true, version: 2, draft: pending };
  const openForReview = { key, reviewForComparison: true };
  const original = await open._handler(owner, { key });
  await assert.rejects(beginReview._handler(other, args));
  await assert.rejects(beginReview._handler(owner, { ...args, version: 1 }));
  await beginReview._handler(owner, args);
  assert.deepEqual(await open._handler(owner, { key }), original);
  assert.deepEqual(await open._handler(owner, { key, reviewForComparison: false }), original);
  assert.equal(await open._handler(other, openForReview), null);
  assert.deepEqual((await open._handler(owner, openForReview)).pendingStory, pending);
  const revised = lines("Revised");
  await savePreview._handler(owner, {
    ...request,
    version: 2,
    kind: "story",
    manuscript: revised,
    comparison: true,
  });
  const after = await open._handler(owner, openForReview);
  assert.equal(after.pendingStory, undefined);
  assert.equal(after.coverUrl, original.coverUrl);
  assert.deepEqual(readDraft(after.data).plan.manuscript, story().manuscript);
  assert.deepEqual(readDraft(after.data).plan.alternateManuscript, revised);
  await beginReview._handler(owner, { ...args, version: 3 });
  await save._handler(owner, {
    key,
    version: 3,
    data: draftText({ ...story(), title: "A new title" }, 5),
    clearCover: false,
  });
  assert.equal((await open._handler(owner, openForReview)).pendingStory, undefined);
});
