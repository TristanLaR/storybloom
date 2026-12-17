import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allowedStep,
  custom,
  draftText,
  newPerson,
  newPlan,
  editorStep,
  photoError,
  bookTitle,
  voices,
  readDraft,
  stepError,
  stepProblem,
  readers,
  toggleChoice,
  summary,
} from "../src/components/wizard/planner/plan";

import { genres, settings, goals, moods, styles, artDirection } from "../convex/lib/storyOptions";
import { checkPreferences, mood, artStyle } from "../convex/lib/storyPreferences";
import { storyInput } from "../src/components/wizard/planner/story-input";
import { coverCache, previewForm } from "../src/components/wizard/planner/preview-request";
import {
  checkoutCover,
  forgetDraftCover,
  readDraftCover,
  rememberCover,
  sampleArt,
  storeDraftCover,
} from "../src/components/wizard/planner/checkout-cover";

function mockTab(t) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, "sessionStorage", descriptor);
    else delete globalThis.sessionStorage;
  });
  const items = new Map();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => items.set(key, value),
      removeItem: (key) => items.delete(key),
    },
  });
}

test("checkout keeps only the latest preview in this tab and matches it to its book", async (t) => {
  mockTab(t);
  const art = sampleArt(example());
  await rememberCover("one", art.style, "For Mira");
  assert.deepEqual(checkoutCover("one"), { cover: art.style, byline: "For Mira" });
  assert.equal(checkoutCover("two"), undefined);
  await rememberCover("two", art.world, "By Sam");
  assert.equal(checkoutCover("one"), undefined);
  assert.deepEqual(checkoutCover("two"), { cover: art.world, byline: "By Sam" });
  await rememberCover("three", "https://example.org/cover.jpg", "For Mira");
  assert.equal(checkoutCover("three"), undefined);
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get() {
      throw new Error("Blocked storage");
    },
  });
  await rememberCover("four", art.style, "For Mira");
  assert.equal(checkoutCover("four"), undefined);
  assert.equal(await storeDraftCover(new Blob(["a"], { type: "image/jpeg" })), undefined);
  assert.equal(readDraftCover("one"), "");
});

test("two drafts share the exact generated cover across a reload without resending either text or images", async (t) => {
  mockTab(t);
  const image = new Blob(["artwork"], { type: "image/jpeg" });
  const draftCoverId = await storeDraftCover(image);
  assert.ok(draftCoverId);
  const otherCover = await storeDraftCover(new Blob(["second"], { type: "image/jpeg" }));
  const manuscript = Array.from({ length: 22 }, (_, i) => (i % 2 ? "First text" : ""));
  const original = { ...example(), agreed: true, draftCoverId, manuscript, title: "A kite" };
  const alternateManuscript = manuscript.map((line) => line && "Second text");
  const compared = { ...original, alternateManuscript };
  const cache = coverCache();
  assert.ok(cache.matches(original, compared));
  assert.ok(cache.matches(compared, { ...compared, dedication: "For Mira" }));
  assert.ok(!cache.matches(compared, { ...compared, style: "Watercolor" }));
  const raw = draftText(compared, editorStep);
  assert.doesNotMatch(raw, /data:image/);
  const restored = readDraft(raw).plan;
  assert.deepEqual(restored.manuscript, manuscript);
  assert.deepEqual(restored.alternateManuscript, alternateManuscript);
  assert.equal(await (await fetch(readDraftCover(restored.draftCoverId))).text(), "artwork");
  const form = previewForm(restored, "story");
  assert.deepEqual([...form.keys()], ["kind", "draft"]);
  assert.doesNotMatch(form.get("draft"), /First text|Second text|draftCoverId|data:image/);
  forgetDraftCover(draftCoverId);
  assert.equal(readDraftCover(draftCoverId), "");
  assert.equal(await (await fetch(readDraftCover(otherCover))).text(), "second");
});

function example() {
  return {
    ...newPlan(),
    genres: ["Adventure"],
    cast: [
      { ...newPerson("main"), name: "Mira", description: "Loves collecting pebbles" },
      { ...newPerson(), name: "Pip", relationship: "Pet dragon" },
    ],
    age: "5",
    worlds: ["Enchanted forest"],
    time: "Sunset",
    season: "Fall",
    goals: ["Build confidence"],
    moods: ["Magical"],
    voice: "Rhyming",
    style: "3D animation",
  };
}

test("review requires a book type, named characters, age, setting, goal, mood and style", () => {
  const plan = example();
  assert.equal(allowedStep(newPlan(), 5), 0);
  assert.equal(allowedStep(plan, 5), 5);
  for (const [key, index] of [
    ["genres", 0],
    ["age", 1],
    ["worlds", 2],
    ["reader", 3],
    ["goals", 3],
    ["moods", 3],
    ["voice", 3],
    ["style", 4],
  ]) {
    assert.equal(allowedStep({ ...plan, [key]: Array.isArray(plan[key]) ? [] : "" }, 5), index);
  }
  assert.match(stepError({ ...plan, cast: [newPerson()] }, 1), /hero/);
  assert.match(stepError({ ...plan, cast: [...plan.cast, newPerson()] }, 1), /companion/);
});

test("custom goals can be combined with other goals and multiple moods in review", () => {
  const plan = {
    ...example(),
    genres: [custom],
    worlds: [custom],
    goals: [custom, "Learn something"],
    moods: ["Calm", "Magical"],
    ownGenre: "  ",
  };
  assert.equal(allowedStep(plan, 5), 0);
  plan.ownGenre = " A field guide ";
  assert.equal(allowedStep(plan, 5), 2);
  plan.ownWorld = " Nana’s garden ";
  assert.equal(allowedStep(plan, 5), 3);
  plan.ownGoal = " Notice small things ";
  assert.equal(allowedStep(plan, 5), 5);
  assert.deepEqual(summary(plan)[2], ["Nana’s garden · Sunset · Fall"]);
  assert.deepEqual(summary(plan)[3], [
    "Notice small things, Learn something",
    "Calm, Magical",
    "An adult reads aloud",
    "Rhyming",
  ]);
  assert.deepEqual(summary(plan)[0], ["A field guide"]);
  assert.equal(summary(plan)[1][1], "Pip · Companion · Pet dragon");
  assert.deepEqual(readDraft(draftText(plan, 6)), { plan, step: 6 });
  assert.equal(
    stepError({ ...plan, ownGoal: " " }, 3),
    "Write your own goal or uncheck “My own idea”.",
  );
  assert.equal(stepError({ ...plan, goals: ["Learn something"], ownGoal: " " }, 3), "");
});

test("book types and places toggle independently and survive review", () => {
  const plan = example();
  plan.genres = toggleChoice(plan.genres, "Mystery");
  plan.worlds = toggleChoice(plan.worlds, "Cloud castle");
  plan.details = "Grandad gives Mira a kite.";
  assert.deepEqual(summary(plan)[0], ["Adventure, Mystery"]);
  assert.deepEqual(summary(plan)[2], ["Enchanted forest → Cloud castle · Sunset · Fall"]);
  assert.equal(summary(plan)[3].at(-1), plan.details);
  assert.deepEqual(readDraft(draftText(plan, 6))?.plan, plan);
  assert.deepEqual(toggleChoice(plan.genres, "Adventure"), ["Mystery"]);
  assert.deepEqual(storyInput(plan).preferences.genres, plan.genres);
});

test("reader age is a whole number, and legacy ranges prompt for an exact age", () => {
  for (const age of ["", "-1", "1.5", "3e1", "Under 3", "3–4 years", "121"])
    assert.ok(stepError({ ...example(), age }, 1));
  for (const age of ["0", "2", "12"]) assert.equal(stepError({ ...example(), age }, 1), "");
  assert.equal(readDraft(draftText({ ...example(), age: "Under 3" }, 6)).step, 1);
});

test("tab drafts omit every character's photo and filename", () => {
  const plan = example();
  const cast = plan.cast.map((person) => ({
    ...person,
    photo: { name: "private.jpg", data: "private" },
  }));
  const serialized = draftText({ ...plan, cast }, 5);
  assert.doesNotMatch(serialized, /photo|private/);
  assert.deepEqual(readDraft(serialized), { plan, step: 5 });
  assert.deepEqual(summary({ ...plan, cast }), summary(plan));
  assert.equal(
    readDraft(JSON.stringify({ plan: { ...plan, cast }, step: 5 })).plan.cast[0].photo,
    undefined,
  );
});

test("corrupted drafts are ignored and stale answers reopen the first incomplete step", () => {
  for (const value of [
    "{",
    "null",
    "{}",
    draftText(example(), 8),
    draftText({ ...example(), cast: [] }, 0),
  ]) {
    assert.equal(readDraft(value), undefined);
  }
  assert.equal(readDraft(draftText({ ...example(), style: "missing" }, 5)).step, 4);
  assert.equal(readDraft(draftText({ ...example(), age: "" }, 5)).step, 1);
});

test("legacy single-select drafts reopen on details without losing character information", () => {
  const { goals, moods, cast, genres, worlds, ...plan } = example();
  delete plan.reader;
  delete plan.details;
  const old = {
    ...plan,
    cast: cast.map(({ name, description, relationship }) => ({ name, description, relationship })),
    genre: genres[0],
    world: worlds[0],
    plot: "Old notes",
    goal: goals[0],
    mood: moods[0],
  };
  assert.deepEqual(readDraft(JSON.stringify({ plan: old, step: 5 })), {
    plan: { ...example(), details: "Old notes" },
    step: 5,
  });
});

test("the same photo limits apply to chosen and pasted images", () => {
  for (const type of ["image/jpeg", "image/png", "image/webp"]) {
    assert.equal(photoError({ type, size: 2097152 }), "");
    assert.ok(photoError({ type, size: 2097153 }));
  }
  assert.ok(photoError({ type: "image/svg+xml", size: 100 }));
});

test("description-only heroes, cover choices and per-page edits survive a refresh", () => {
  const plan = {
    ...example(),
    title: "A small voice",
    author: "Jo",
    dedication: "For Pip",
    coverArt: "world",
    manuscript: Array(23).fill("An edited line"),
    pageEdits: { 0: "Pip was lost.", 21: "" },
  };
  plan.cast[0].appearance = "Red boots and a green scarf";
  const draft = readDraft(draftText(plan, editorStep));
  assert.deepEqual(draft, { plan, step: editorStep });
  assert.match(summary(draft.plan)[1][0], /Red boots/);
  assert.deepEqual(draft.plan.pageEdits, plan.pageEdits);
});

test("blank title stays empty until requested and a solo brief never gains a sample sidekick or plot", () => {
  const plan = {
    ...example(),
    genres: ["Silly story"],
    cast: [{ ...newPerson("main"), name: "Lennon" }],
    worlds: ["At home"],
    age: "2",
    details: "Pink Bunny hops on the sofa",
  };
  assert.equal(bookTitle(plan), "");
  plan.title = "Pink Bunny’s Big Hop";
  const brief = storyInput(plan);
  assert.equal(brief.title, plan.title);
  assert.match(JSON.stringify(brief), /Pink Bunny/);
  assert.doesNotMatch(JSON.stringify(brief), /Pip|pancake/i);
  assert.equal(brief.preferences.age, 2);
  plan.title = "My own title";
  assert.equal(bookTitle(plan), plan.title);
});

test("Back and story edits reuse the right cover, including the original after undo", () => {
  const cache = coverCache();
  const plan = readDraft(draftText({ ...example(), agreed: true, titleHint: "Red kite" }, 5)).plan;
  const file = new File(["pixels"], "photo.jpg", { type: "image/jpeg" });
  plan.cast[0].photo = file;
  cache.save(plan, file);
  const first = cache.get(plan);
  assert.ok(first);
  assert.equal(cache.get({ ...plan, title: "Red kite", manuscript: ["new words"] }), first);
  assert.equal(cache.get({ ...plan, dedication: "For the kite flyer" }), first);
  assert.equal(cache.get({ ...plan, style: "Watercolor" }), "");
  assert.equal(
    cache.get({
      ...plan,
      cast: [{ ...plan.cast[0], photo: new File([file], file.name) }, plan.cast[1]],
    }),
    "",
  );
  cache.save({ ...plan, author: "New author" }, file);
  assert.equal(cache.get(plan), first);
  cache.clear();
  assert.equal(cache.get(plan), "");
});

test("old reading choices split into reader and writing style", () => {
  for (const [voice, reader, writing] of [
    ["Read aloud", readers[0], voices[0]],
    ["Rhyming", readers[0], "Rhyming"],
    ["Early reader", readers[1], voices[0]],
  ]) {
    const draft = readDraft(
      JSON.stringify({
        plan: { ...example(), reader: undefined, voice, spread: undefined },
        step: editorStep,
      }),
    );
    assert.equal(draft.plan.reader, reader);
    assert.equal(draft.plan.voice, writing);
    assert.equal(draft.step, 6);
  }
});

test("extra views, main photo changes and story details affect cover reuse but stay out of tab storage", () => {
  const plan = example();
  const cache = coverCache();
  const photos = ["a", "b", "c"].map(
    (data) => new File([data], "private.png", { type: "image/png" }),
  );
  const hero = plan.cast[0];
  hero.photo = photos[0];
  hero.additionalPhotos = [photos[1]];
  hero.photoNotes = "Star-shaped glasses";
  plan.detailPhotos = [{ file: photos[2], label: "The red scarf" }];
  cache.save(plan, new Blob(["cover"]));
  const url = cache.get(plan);
  assert.ok(url);
  assert.doesNotMatch(draftText(plan, 5), /private.png|Star-shaped glasses|The red scarf|photo/i);
  assert.match(storyInput(plan).characters[0].description, /Star-shaped glasses/);
  assert.deepEqual(storyInput(plan).preferences.visualDetails, ["The red scarf"]);
  hero.additionalPhotos.push(photos[2]);
  assert.equal(cache.get(plan), "");
  hero.additionalPhotos.pop();
  [hero.photo, hero.additionalPhotos[0]] = [hero.additionalPhotos[0], hero.photo];
  assert.equal(cache.get(plan), "");
  [hero.photo, hero.additionalPhotos[0]] = [hero.additionalPhotos[0], hero.photo];
  assert.equal(cache.get(plan), url);
  plan.detailPhotos[0].label = " ";
  assert.equal(cache.get(plan), "");
  assert.match(stepError(plan, 3), /match/);
  plan.detailPhotos[0] = { file: photos[0], label: "The red scarf" };
  assert.equal(cache.get(plan), "");
  cache.clear();
});

test("multiple heroes and companions retain their roles across editing, review, caching and checkout", () => {
  const plan = example();
  const cache = coverCache();
  plan.cast.push({ ...newPerson(), name: "Skipper", relationship: "Favorite stuffed toy" });
  cache.save(plan, new Blob(["cover"]));
  plan.cast[1].role = "main";
  assert.equal(cache.get(plan), "");
  const saved = readDraft(draftText(plan, 6)).plan;
  assert.deepEqual(saved.cast, plan.cast);
  assert.deepEqual(
    storyInput(saved).characters.map((c) => c.role),
    ["main", "main", "supporting"],
  );
  assert.match(summary(saved)[1][1], /Pip · Hero/);
  assert.match(summary(saved)[1][2], /Skipper · Companion/);
  plan.cast[1].role = "supporting";
  assert.ok(cache.get(plan));
  cache.clear();
});

test("all wizard options pass draft and story validation, including custom choices", () => {
  const plan = {
    ...example(),
    genres: [...genres, custom],
    ownGenre: "Treasure hunt",
    worlds: [...settings, custom],
    ownWorld: "Grandma’s garden",
    goals: [...goals, custom],
    ownGoal: "Sing together",
    moods,
  };
  assert.deepEqual(readDraft(draftText(plan, 6)).plan, plan);
  for (const voice of voices) checkPreferences(storyInput({ ...plan, voice }).preferences);
  for (const style of styles) {
    assert.ok(artDirection(style));
    assert.ok(artStyle.members.some((v) => v.value === style));
    assert.equal(stepError({ ...plan, style }, 4), "");
  }
  for (const name of moods) assert.ok(mood.members.some((v) => v.value === name));
});

test("expanded goals and custom moods survive a cast round trip, review and writing", () => {
  const plan = {
    ...example(),
    goals: ["Welcome a sibling", custom],
    ownGoal: "Feel included",
    moods: [custom, ...moods],
    ownMood: "  A little spooky  ",
    details: "A yellow quilt",
  };
  assert.equal(allowedStep(plan, 1), 1);
  const restored = readDraft(draftText(plan, 1)).plan;
  assert.equal(allowedStep(restored, 6), 6);
  const input = storyInput(restored);
  assert.deepEqual(input.preferences.goals, ["Welcome a sibling", "Feel included"]);
  assert.equal(input.mood, "A little spooky");
  assert.deepEqual(input.preferences.moods, ["A little spooky", ...moods]);
  assert.equal(input.preferences.details, plan.details);
  assert.match(
    summary(restored)[3].join(", "),
    /Welcome a sibling, Feel included, A little spooky/,
  );
  checkPreferences(input.preferences);
  assert.ok(mood.members.some((m) => m.value === "Custom"));
  const empty = { ...plan, ownMood: "   " };
  assert.equal(stepProblem(empty, 3).field, "moods");
  assert.equal(allowedStep(empty, 6), 3);
  assert.equal(stepProblem({ ...plan, goals: [] }, 3).field, "goals");
  assert.equal(stepProblem({ ...plan, ownMood: "a".repeat(101) }, 3).field, "moods");
});

test("old suggestions reopen in the editable title field and can be cleared", () => {
  const old = { ...example(), titleHint: "Dancing Pebbles", ownMood: undefined };
  const restored = readDraft(draftText(old, 5)).plan;
  assert.equal(restored.title, old.titleHint);
  assert.equal(restored.ownMood, "");
  restored.title = "";
  assert.equal(bookTitle(restored), "");
});

test("editor art notes preserve the cached cover, text and references without another render", async () => {
  const cache = coverCache();
  const plan = { ...example(), agreed: true, manuscript: Array(22).fill("An edited line") };
  const image = new File(["cover"], "preview.jpg", { type: "image/jpeg" });
  plan.cast[0].photo = image;
  cache.save(plan, image);
  const url = cache.get(plan);
  for (const note of ["Short beard", "Red shirt", "Bright smile", "Keep freckles"]) {
    plan.cast = cache.withArtNotes(plan, [note, ""]);
    assert.equal(cache.get(plan), url);
    assert.equal(plan.cast[0].photo, image);
    const draft = readDraft(draftText(plan, editorStep));
    assert.deepEqual(draft.plan.manuscript, plan.manuscript);
    assert.equal(storyInput(draft.plan).characters[0].illustrationNotes, note);
  }
  assert.equal(await (await fetch(url)).text(), "cover");
  cache.clear();
  await assert.rejects(fetch(url));
});
