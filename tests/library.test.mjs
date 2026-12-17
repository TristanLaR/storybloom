import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { shelfEntry } from "../src/components/storybook/shelf";
import { otherDrafts, otherDraftsKey, switchDraft } from "../src/components/storybook/tab-drafts";
import { draftKey, draftText, newPlan, sampleKey } from "../src/components/wizard/planner/plan";
import { starters } from "../src/components/wizard/planner/starters";
import { genres, goals, moods } from "../convex/lib/storyOptions";

test("setup, generation and story review resume the current step on the shelf", () => {
  const book = { _id: "book", coverImageId: "old", coverSize: "1K" };
  for (const state of [
    { status: "setup" },
    { status: "generating" },
    { status: "draft", awaitingApproval: true },
  ]) {
    const entry = shelfEntry({ ...book, ...state });
    assert.equal(entry.href, "/book/book/generating");
    assert.equal(entry.ready, false);
  }
  assert.equal(
    shelfEntry({ ...book, status: "draft", awaitingApproval: true }).label,
    "Review story",
  );
});

test("a completed, editable book is ready to read even before being finalized", () => {
  const draft = { _id: "b", status: "draft" };
  assert.equal(shelfEntry(draft).ready, false);
  for (const status of ["finalized", "ordered"])
    assert.equal(shelfEntry({ ...draft, status }).ready, true);
  for (const coverSize of ["1K", "4K", "high"]) {
    const entry = shelfEntry({ ...draft, coverImageId: "cover", coverSize });
    assert.deepEqual(entry, { href: "/book/b", label: "Ready", ready: true });
  }
});

test("every story starter points to real art and supported planner choices", () => {
  assert.equal(new Set(starters.map((s) => s.id)).size, starters.length);
  for (const starter of starters) {
    assert.ok(existsSync("public/storybloom/wizard/" + starter.art + ".webp"));
    for (const [key, choices] of Object.entries({ genres, goals, moods })) {
      assert.ok(starter[key].length > 0 && starter[key].every((name) => choices.includes(name)));
    }
  }
});

test("starting fresh preserves earlier stories and switching keeps both drafts in this tab", () => {
  const entries = new Map();
  const storage = {
    setItem: (key, value) => entries.set(key, value),
    getItem: (key) => entries.get(key) ?? null,
    removeItem: (key) => entries.delete(key),
  };
  const first = newPlan();
  first.genres = ["Bedtime"];
  first.cast[0].name = "Sky";
  first.cast[0].photo = new File(["test"], "private.jpg", { type: "image/jpeg" });
  first.age = "6";
  const one = draftText(first, 2);
  storage.setItem(draftKey, one);
  storage.setItem(sampleKey, "Sky");
  switchDraft(storage);
  assert.equal(storage.getItem(draftKey), null);
  assert.equal(storage.getItem(sampleKey), null);
  const saved = () => otherDrafts(storage.getItem(otherDraftsKey));
  assert.equal(saved()[0].step, 2);
  assert.doesNotMatch(storage.getItem(otherDraftsKey), /private.jpg/);
  const two = draftText({ ...newPlan(), genres: ["Adventure"] }, 1);
  storage.setItem(draftKey, two);
  switchDraft(storage, saved()[0].raw);
  assert.equal(storage.getItem(draftKey), one);
  assert.deepEqual(
    saved().map((e) => e.raw),
    [two],
  );
  switchDraft(storage, two);
  assert.equal(storage.getItem(draftKey), two);
  assert.deepEqual(
    saved().map((e) => e.raw),
    [one],
  );
  assert.throws(
    () =>
      switchDraft({
        ...storage,
        setItem() {
          throw new Error("quota");
        },
      }),
    /quota/,
  );
  assert.equal(storage.getItem(draftKey), two);
});
