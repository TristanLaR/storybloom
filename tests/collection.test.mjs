import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addSaved,
  characterInput,
  collectCharacters,
  loadCharacter,
  openSlot,
  queueCharacters,
  restoreCharacterPhotos,
} from "../src/components/storybook/characters";
import {
  draftText,
  newPerson,
  newPlan,
  photosFor,
  readDraft,
} from "../src/components/wizard/planner/plan";
import { coverCache, previewForm } from "../src/components/wizard/planner/preview-request";
import { storyInput } from "../src/components/wizard/planner/story-input";

const saved = {
  _id: "saved-character",
  role: "supporting", // Older templates could have a permanent role.
  name: "Rae",
  appearance: "Yellow scarf",
  description: "Always asks why",
  age: "5",
  pronouns: "They / them",
  photoUrls: [],
};
const withPhotos = {
  ...saved,
  photoUrls: ["data:image/png;base64,AQ==", "data:image/jpeg;base64,Ag=="],
};

test("the book chooses the role and can reuse saved reader details", async () => {
  const person = await loadCharacter(saved);
  const plan = newPlan();
  const first = addSaved(plan, saved, person);
  assert.equal(first.cast[0].role, "main");
  assert.equal(first.age, "5");
  assert.equal(first.pronouns, saved.pronouns);
  assert.equal(first.cast[0].appearance, saved.appearance);
  assert.equal(first.cast[0].description, saved.description);
  assert.deepEqual(addSaved({ ...plan, ...first }, saved, person), {});
  plan.age = "7";
  assert.equal(addSaved(plan, saved, person).age, "7");
  plan.cast[0].name = "Clover";
  const second = addSaved(plan, saved, person);
  assert.equal(second.cast[0].name, "Clover");
  assert.equal(second.cast[1].role, "supporting");
  assert.equal(second.age, undefined);
  assert.equal(second.pronouns, undefined);
});

test("adding a character respects filled fields, chosen roles and the four-character limit", async () => {
  const plan = newPlan();
  plan.cast.push({ ...newPerson("main"), name: "rae", relationship: "cousin" });
  const { cast } = addSaved(plan, saved, await loadCharacter(saved));
  assert.equal(cast[1].role, "main");
  assert.equal(cast[1].relationship, "cousin");
  cast[0].description = "Loves swimming";
  cast.push({ ...newPerson(), name: "Juno" }, { ...newPerson(), name: "Echo" });
  assert.equal(openSlot(cast, "Rae"), -1);
  assert.equal(openSlot(cast, "ECHO"), 3);
  assert.equal(openSlot(cast, "Sky"), -1);
});

test("a saved companion keeps its identifying details in the wizard, cover and checkout", async () => {
  const entry = {
    ...withPhotos,
    name: "Pink Bunny",
    appearance: "Pink stuffy with one bent ear",
    description: "Loves cuddles",
    relationship: "Favorite toy",
    pronouns: "She / her",
  };
  const plan = newPlan();
  plan.cast[0].name = "Hero";
  plan.agreed = true;
  plan.age = "2";
  plan.pronouns = "They / them";
  Object.assign(plan, addSaved(plan, entry, await loadCharacter(entry)));
  assert.equal((await characterInput(plan.cast[1])).relationship, entry.relationship);
  const restored = readDraft(draftText(plan, 0)).plan;
  restored.cast = await restoreCharacterPhotos(restored.cast, [entry]);
  const { cast } = JSON.parse(previewForm(restored, "cover").get("draft")).plan;
  assert.equal(cast[1].relationship, entry.relationship);
  assert.equal(cast[1].appearance, entry.appearance);
  assert.equal(cast[1].age, entry.age);
  assert.equal(cast[1].pronouns, entry.pronouns);
  const story = storyInput(restored);
  assert.equal(story.preferences.age, 2);
  assert.equal(story.preferences.pronouns, plan.pronouns);
  assert.equal(story.characters[1].relationship, entry.relationship);
  assert.match(story.characters[1].description, /Age 5.*She \/ her.*one bent ear.*Loves cuddles/);
});

test("a guest can claim a text-only draft once, without storing files or photo notes in tab storage", async () => {
  const plan = newPlan();
  plan.genres = ["Adventure"];
  plan.age = "4";
  plan.cast[0].name = "Bee";
  plan.cast[0].photo = new File(["abc"], "private.png", { type: "image/png" });
  plan.cast[0].photoNotes = "Private photo notes";
  plan.cast.push(await loadCharacter(saved));
  const queued = queueCharacters(plan);
  const raw = draftText(queued, 2);
  assert.doesNotMatch(raw, /private|photoNotes|image\/png/i);
  const draft = readDraft(raw);
  assert.equal(draft.step, 2);
  assert.equal(draft.plan.pendingCharacters, true);
  assert.equal(queueCharacters(draft.plan).cast[0].draftKey, queued.cast[0].draftKey);
  const calls = [];
  const save = async (input) => {
    calls.push(input);
    return "linked";
  };
  const linked = await collectCharacters(draft.plan, save);
  assert.equal(linked.cast[0].templateId, "linked");
  assert.equal(linked.cast[1].templateId, saved._id);
  assert.equal(linked.pendingCharacters, false);
  await collectCharacters(queueCharacters(readDraft(draftText(linked, 2)).plan), save);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].photos, []);
  assert.equal(calls[0].paint, false);
  assert.equal(calls[0].age, "4");
  assert.equal(calls[0].role, undefined);
});

test("only new characters receive a portrait request when the wizard option is checked", async () => {
  const plan = newPlan();
  plan.cast[0].name = "Poppy";
  plan.cast[0].appearance = "Brown curls";
  plan.cast.push(await loadCharacter(saved));
  const requests = [];
  const save = async (input) => {
    requests.push(input);
    return "poppy";
  };
  const linked = await collectCharacters(queueCharacters(plan), save, true);
  await collectCharacters(queueCharacters(linked), save, true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].name, "Poppy");
  assert.equal(requests[0].paint, true);
});

test("leaving the wizard open preserves photo order on sign-in and keeps account metadata out of requests", async () => {
  const plan = newPlan();
  plan.agreed = true;
  plan.keepCharacters = true;
  plan.cast[0] = { ...(await loadCharacter(withPhotos)), templateId: undefined, role: "main" };
  const queued = queueCharacters(plan);
  const linked = await collectCharacters(queued, async (details) => {
    assert.equal(details.appearance, "Yellow scarf");
    assert.deepEqual(
      details.photos.map((p) => new Uint8Array(p.bytes)[0]),
      [1, 2],
    );
    return saved._id;
  });
  for (const kind of ["title", "story", "cover"]) {
    const data = previewForm(linked, kind);
    assert.doesNotMatch(
      data.get("draft"),
      /saved-character|templateId|draftKey|restorePhotos|pendingCharacters|keepCharacters/,
    );
    assert.equal(data.getAll("photo0").length, kind === "cover" ? 2 : 0);
  }
  assert.deepEqual(await characterInput(linked.cast[0]), await characterInput(plan.cast[0]));
});

test("outfit choices stay separate from photo clues and can change for just one book", async () => {
  const entry = { ...withPhotos, appearance: "The child in blue", illustrationNotes: "Red shirt" };
  const plan = newPlan();
  plan.agreed = true;
  Object.assign(plan, addSaved(plan, entry, await loadCharacter(entry)));
  const hero = plan.cast[0];
  assert.equal(hero.photoNotes, entry.appearance);
  assert.equal((await characterInput(hero)).illustrationNotes, "Red shirt");
  const cache = coverCache();
  cache.save(plan, new Blob(["red"]));
  hero.illustrationNotes = "Green overalls";
  assert.equal(cache.get(plan), "");
  assert.equal(entry.illustrationNotes, "Red shirt");
  const draft = readDraft(draftText(plan, 1)).plan;
  draft.cast = await restoreCharacterPhotos(draft.cast, [entry]);
  const cover = JSON.parse(previewForm(draft, "cover").get("draft")).plan.cast[0];
  assert.equal(cover.appearance, "The child in blue");
  assert.equal(cover.illustrationNotes, "Green overalls");
  assert.equal(storyInput(draft).characters[0].illustrationNotes, "Green overalls");
  assert.equal(openSlot([{ ...newPerson(), illustrationNotes: "Red hat" }], "Bee"), 1);
  cache.clear();
});

test("reopening a book refreshes only the requested photos and preserves book edits", async () => {
  const plan = newPlan();
  plan.cast[0] = {
    ...(await loadCharacter(withPhotos)),
    role: "main",
    name: "Ray",
    description: "Book-only changes",
  };
  const draft = readDraft(draftText(plan, 0)).plan;
  assert.equal(photosFor(draft.cast[0]).length, 0);
  const [person] = await restoreCharacterPhotos(draft.cast, [withPhotos]);
  assert.equal(photosFor(person).length, 2);
  assert.equal(person.photoNotes, saved.appearance);
  assert.equal(person.name, "Ray");
  assert.equal(person.description, "Book-only changes");
  assert.equal(person.role, "main");
  const [missing] = await restoreCharacterPhotos(draft.cast, []);
  assert.equal(missing.restorePhotos, false);
  assert.equal(missing.photo, undefined);
  const [removed] = await restoreCharacterPhotos(
    [{ ...draft.cast[0], restorePhotos: false }],
    [withPhotos],
  );
  assert.equal(removed.photo, undefined);
});

test("opting out clears a pending save, and retries reuse the same key", async () => {
  const plan = newPlan();
  plan.cast[0].name = "Puff";
  const queued = queueCharacters(plan);
  let original;
  await assert.rejects(
    collectCharacters(queued, async ({ draftKey }) => {
      original = draftKey;
      throw new Error("offline");
    }),
  );
  assert.equal(queueCharacters(queued).cast[0].draftKey, original);
  const optedOut = { ...queued, keepCharacters: false };
  assert.equal(queueCharacters(optedOut).pendingCharacters, false);
  const cleared = await collectCharacters(optedOut, () =>
    assert.fail("Opted-out characters must stay local"),
  );
  assert.equal(cleared.pendingCharacters, false);
});
