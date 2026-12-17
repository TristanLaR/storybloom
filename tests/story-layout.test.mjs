import { test } from "node:test";
import {
  editorDraft,
  maxLastScene,
  facingManuscript,
  isTextPage,
  maxSceneText,
} from "../convex/lib/bookLayout";
import assert from "node:assert/strict";
import {
  firstEmptySpread,
  mapScenes,
  storyQuestion,
  spreadForLine,
  spreads,
} from "../src/components/wizard/planner/story-layout";

test("the editor shows the front cover, eleven facing-page pairs and the dedication", () => {
  assert.deepEqual(spreads[0].lines, []);
  assert.equal(spreads[0].label, "Front cover");
  assert.equal(spreads.at(-1).label, "Dedication");
  assert.equal(spreads.length, 13);
  for (let i = 1; i <= 11; i++) {
    assert.equal(spreads[i].label, `Pages ${i * 2}–${i * 2 + 1}`);
    assert.deepEqual(spreads[i].lines, [i * 2 - 2, i * 2 - 1]);
  }
  assert.deepEqual(spreads[12].lines, [22]);
  spreads.forEach(({ lines }, i) => lines.forEach((line) => assert.equal(spreadForLine(line), i)));
});

test("only the eleven right-hand story pages require words", () => {
  const draft = Array(23).fill("Words");
  draft[2] = "";
  draft[22] = "";
  assert.equal(firstEmptySpread(draft), -1);
  draft[19] = "  ";
  assert.equal(firstEmptySpread(draft), 10);
  draft[19] = "More words";
  assert.equal(firstEmptySpread(draft), -1);
});

test("drafts keep every word when earlier two-sided scenes move to the right", () => {
  const text = ["first", "second", "alone", "", "", "right", "closing"];
  const draft = facingManuscript(text);
  assert.deepEqual(draft, ["", "first\nsecond", "", "alone", "", "right", "closing"]);
  assert.deepEqual(facingManuscript(draft), draft);
  assert.equal(text[0], "first");
  assert.equal(facingManuscript(["a".repeat(150), "b".repeat(150), "end"])[1].length, maxSceneText);
  assert.equal(isTextPage({ pageType: "story", pageNumber: 2 }, true), false);
  assert.equal(isTextPage({ pageType: "story", pageNumber: 3 }, true), true);
  assert.equal(isTextPage({ pageType: "back_cover", pageNumber: 24 }, true), true);
  assert.equal(isTextPage({ pageType: "story", pageNumber: 3 }), false);
});

test("the old ending moves to the final scene only once and leaves the dedication intact", () => {
  const old = Array(23).fill("x".repeat(150));
  const draft = editorDraft(old, "For my little star");
  assert.equal(draft[21].length, maxLastScene);
  assert.equal(draft[21], old.slice(-3).join("\n"));
  assert.equal(draft[22], "For my little star");
  assert.deepEqual(editorDraft(draft.slice(0, -1), draft.at(-1)), draft);
  assert.equal(editorDraft(old.slice(0, -1)).at(-1), "");
});

test("the map links the actual eleven story passages to the writer's scene ranges", () => {
  const draft = Array.from({ length: 23 }, (_, i) => "Page " + (i + 2));
  const parts = mapScenes(draft);
  assert.deepEqual(
    parts.map((part) => part.range),
    ["2–7", "8–13", "14–19", "20–23"],
  );
  const scenes = parts.flatMap((part) => part.scenes);
  assert.equal(scenes.length, 11);
  scenes.forEach(({ spread, page, excerpt }, i) => {
    assert.equal(spread, i + 1);
    assert.equal(page, 2 * i + 3);
    assert.equal(excerpt, "Page " + page);
  });
  assert.equal(storyQuestion(parts[0].id, "Mira"), "What does Mira want to do?");
  assert.equal(storyQuestion(parts[0].id), "What does your hero want to do?");
});

test("the map shows edits and gaps without modifying the story or including the dedication", () => {
  const draft = Array(23).fill("");
  draft[1] = "First line.\n Second line.";
  draft[3] = "   ";
  draft[22] = "Only for you";
  const scenes = mapScenes(draft).flatMap((part) => part.scenes);
  assert.equal(scenes[0].excerpt, "First line. Second line.");
  assert.equal(draft[1], "First line.\n Second line.");
  assert.equal(scenes[1].excerpt, "");
  assert.ok(scenes.every((scene) => !scene.excerpt.includes("Only for you")));
  draft[3] = "Another line.";
  assert.equal(mapScenes(draft)[0].scenes[1].excerpt, "Another line.");
});
