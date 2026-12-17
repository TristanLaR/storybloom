import { review } from "./story-fixtures.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateStoryWithOpenAI } from "../convex/ai/story";
import { pictureBookArc } from "../convex/ai/pictureBook";
import { storyProfile } from "../convex/lib/storyArc";
import { BOOK_SPECS } from "../convex/lib/config";
import { currentPicture, pictureIdeas, editorDraft, maxSceneText } from "../convex/lib/bookLayout";
import { genres, goals, moods, voices, readers } from "../convex/lib/storyOptions";
import { mapScenes, storyQuestion } from "../src/components/wizard/planner/story-layout";

process.env.OPENAI_API_KEY = "offline-test";

const brief = {
  age: 5,
  genres: ["Space"],
  places: ["At home"],
  moods: ["Playful"],
  goals: ["Just for fun"],
  voice: voices[0],
  reader: readers[0],
  pronouns: "Use name",
  details: "The silver blanket is the moon.",
  dedication: "For our little explorer",
};
const params = {
  title: "A Moon of My Own",
  characters: [{ name: "Kit", role: "main", description: "Builds blanket forts" }],
  artStyle: "Watercolor",
  mood: brief.moods[0],
  theme: brief.genres[0],
  setting: { primary: brief.places[0] },
  preferences: brief,
};

test("different briefs get distinct story structures on exactly the same eleven spreads", () => {
  const cases = [
    [{}, "classic"],
    [{ genres: ["Adventure", "Space"] }, "journey"],
    [{ genres: ["Mystery", "Time travel"] }, "mystery"],
    [{ goals: ["Wind down for bed"] }, "circle"],
    [{ genres: ["Silly story"] }, "three"],
    [{ voice: "Repeating refrain" }, "cumulative"],
    [{ goals: ["Say goodbye"] }, "connection"],
    [{ genres: ["Birthday"] }, "celebration"],
  ];
  const expected = Array.from({ length: 11 }, (_, i) => [i * 2 + 2, i * 2 + 3]);
  const guides = new Set();
  for (const [choices, pattern] of cases) {
    const p = { ...brief, ...choices };
    assert.equal(storyProfile(p).pattern, pattern);
    const guide = pictureBookArc(p);
    guides.add(
      guide
        .split("\n")
        .filter((line) => line.startsWith("Scenes "))
        .join("\n"),
    );
    const pairs = [...guide.matchAll(/\[(\d+)–(\d+)\]/g)].map(([, l, r]) => [+l, +r]);
    assert.deepEqual(pairs, expected);
    const map = mapScenes([], pattern);
    assert.deepEqual(
      map.map((p) => p.range),
      ["2–7", "8–13", "14–19", "20–23"],
    );
    assert.deepEqual(
      map.flatMap((p) => p.scenes.map((s) => s.page)),
      expected.map(([, r]) => r),
    );
    for (const part of map) assert.ok(storyQuestion(part.id, "Kit", pattern));
  }
  assert.equal(guides.size, cases.length);
  assert.equal(BOOK_SPECS.storySpreads * 2 + 2, BOOK_SPECS.totalPages);
});

test("mixed genres share a plot and the reader's age and emotional goals still matter", () => {
  const p = {
    ...brief,
    age: 2,
    genres: ["Bedtime", "Silly story", "Mystery"],
    goals: ["Handle a change"],
  };
  assert.deepEqual(storyProfile(p), {
    pattern: "mystery",
    bedtime: true,
    silly: true,
    gentle: true,
  });
  assert.equal(pictureBookArc({ ...p, genres: [...p.genres].reverse() }), pictureBookArc(p));
  assert.match(pictureBookArc(p), /fair clue/);
  assert.match(pictureBookArc(p), /slow the rhythm/);
  assert.match(pictureBookArc(p), /establish a pattern twice/);
  assert.match(pictureBookArc(p), /mixed feelings/);
  assert.equal(storyProfile({ ...brief, age: 2 }).pattern, "cumulative");
  const sleepy = {
    ...p,
    genres: ["Bedtime"],
    moods: ["Playful", "Exciting"],
    goals: ["Practice kindness", "Build confidence"],
  };
  assert.equal(storyProfile(sleepy).pattern, "circle");
  assert.doesNotMatch(pictureBookArc(sleepy), /clue|first attempt/);
  assert.match(storyQuestion("choice", "Kit", "circle"), /quiet/);
  assert.match(storyQuestion("choice", "Kit", "mystery"), /clues/);
});

test("every preset and custom input has a complete guide without promoting user text to instructions", () => {
  const custom = "My one-of-a-kind request";
  for (const genre of [...genres, custom]) {
    for (const goal of [...goals, custom]) {
      for (const age of [2, 4, 7, 10]) {
        const p = {
          ...brief,
          age,
          genres: [genre],
          goals: [goal],
          moods: [...moods, custom],
          details: custom,
        };
        const guide = pictureBookArc(p);
        assert.equal(guide.match(/\[\d+–\d+\]/g)?.length, 11);
        assert.ok(!guide.includes(custom));
      }
    }
  }
});

function book() {
  return {
    storyboard: Array.from({ length: 11 }, (_, i) => "Kit counts star " + (i + 1)),
    coverPrompt: "Kit in a blanket fort",
    premises: [
      "Kit catches a moonbeam.",
      "Kit makes a blanket moon.",
      "Kit traces the moon’s trail.",
    ],
    chosenPremise: 2,
    spreads: Array.from({ length: 11 }, (_, i) => ({
      imagePrompt: "Kit counts " + (i + 1) + " stars.",
      rightText:
        i === 10
          ? "Good night, stars."
          : i % 3
            ? "Kit sees " + (i + 1) + " stars."
            : "One more star!",
    })),
  };
}

function mockStory(t, reply, edited = review(reply)) {
  return t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.ok(url.endsWith("/responses"));
    const payload = JSON.parse(init.body);
    const data = payload.text.format.name === "picture_book_review" ? edited : reply;
    return Response.json({
      status: "completed",
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(data) }] }],
    });
  });
}

test("a two-pass draft sets the pacing and places words, images and dedication on the correct pages", async (t) => {
  const reply = book();
  reply.spreads[10].rightText = "x".repeat(maxSceneText);
  const api = mockStory(t, reply);
  const ages = [0, 2, 3, 5, 6, 8, 9, 12];
  for (const [i, age] of ages.entries()) {
    const preferences = { ...brief, age, reader: readers[i % 2], voice: voices[i % voices.length] };
    const { pages, exchange } = await generateStoryWithOpenAI({ ...params, preferences });
    assert.equal(api.mock.callCount(), (i + 1) * 2);
    const payload = JSON.parse(api.mock.calls[i * 2].arguments[1].body);
    const editor = JSON.parse(api.mock.calls[i * 2 + 1].arguments[1].body);
    const reviewed = JSON.parse(editor.input);
    assert.deepEqual(reviewed.brief, JSON.parse(payload.input));
    assert.deepEqual(
      reviewed.scenes,
      reply.spreads.map((spread, i) => ({ sceneNumber: i + 1, ...spread })),
    );
    assert.deepEqual(Object.keys(reviewed), ["brief", "scenes"]);
    assert.equal(editor.previous_response_id, undefined);
    assert.equal(editor.store, false);
    assert.equal(editor.text.format.strict, true);
    assert.equal(editor.text.format.name, "picture_book_review");
    assert.equal(editor.text.format.schema.properties.scenes.minItems, 11);
    assert.equal(editor.text.format.schema.properties.scenes.maxItems, 11);
    assert.match(editor.instructions, /independent developmental editor/);
    assert.match(editor.instructions, /pictures alone/);
    assert.match(editor.instructions, /Hide the names/);
    assert.match(editor.instructions, /both sides of a broken turn/);
    assert.doesNotMatch(
      editor.input + editor.instructions,
      /Kit catches a moonbeam|Kit counts star 1|Kit in a blanket fort/,
    );
    assert.deepEqual(JSON.parse(payload.input).preferences, preferences);
    assert.deepEqual(JSON.parse(exchange.output), {
      writer: reply,
      editor: { input: reviewed, output: review(book()) },
    });
    assert.ok(
      payload.instructions.includes(
        age < 3 ? "6–15" : age < 6 ? "10–24" : age < 9 ? "16–35" : "24–42",
      ),
    );
    assert.match(payload.instructions, /pages 2–23/);
    assert.match(payload.instructions, /Page 24 holds only/);
    assert.ok(payload.instructions.includes(maxSceneText + " characters"));
    const fields = payload.text.format.schema.properties;
    assert.equal(fields.storyboard.minItems, 11);
    assert.equal(fields.storyboard.maxItems, 11);
    assert.equal(fields.premises.minItems, 3);
    assert.equal(fields.premises.maxItems, 3);
    assert.deepEqual(fields.chosenPremise.enum, [1, 2, 3]);
    assert.match(payload.instructions, /three distinct one-sentence premises/);
    assert.match(payload.instructions, /removing each middle scene/);
    const schema = fields.spreads;
    assert.equal(schema.minItems, 11);
    assert.equal(schema.maxItems, 11);
    assert.deepEqual(schema.items.required, ["imagePrompt", "rightText"]);
    assert.equal(pages.length, 24);
    assert.equal(pages[0].textContent, params.title);
    assert.equal(pages[23].pageType, "dedication");
    assert.equal(pages[23].textContent, brief.dedication);
    assert.equal(pages[23].imagePrompt, "");
    const draft = editorDraft(
      pages.slice(1, -1).map((page) => page.textContent),
      brief.dedication,
    );
    for (const [j, spread] of reply.spreads.entries()) {
      const [left, right] = pages.slice(2 * j + 1, 2 * j + 3);
      assert.equal(left.imagePrompt, spread.imagePrompt);
      assert.equal(left.textContent, "");
      assert.equal(right.textContent, spread.rightText);
      assert.equal(draft[right.pageNumber - 2], spread.rightText);
    }
  }
});

test("invalid books cannot spill onto the cover, illustration pages or dedication, or lose words silently", async (t) => {
  const reply = book();
  const api = mockStory(t, reply);
  const generate = () => generateStoryWithOpenAI(params);
  for (const change of [
    (b) => b.spreads.pop(),
    (b) => b.spreads.push(b.spreads[0]),
    (b) => (b.closingText = "continued on page 24"),
    (b) => (b.spreads[0].leftText = "on the illustration"),
    (b) => (b.spreads.at(-1).rightText = "x".repeat(maxSceneText * 2 + 1)),
    (b) => (b.spreads[5].rightText = "  "),
    (b) => (b.spreads[1].imagePrompt = ""),
    (b) => b.storyboard.pop(),
    (b) => b.premises.pop(),
    (b) => (b.premises[1] = b.premises[0].toUpperCase()),
    (b) => (b.chosenPremise = 0),
    (b) => (b.chosenPremise = 4),
    (b) => (b.storyboard[6] = b.storyboard[5]),
  ]) {
    Object.assign(reply, book());
    delete reply.closingText;
    change(reply);
    const before = api.mock.callCount();
    await assert.rejects(generate(), /invalid picture book/);
    assert.equal(api.mock.callCount(), before + 1);
  }
});

test("a review cannot approve a broken sequence", async (t) => {
  const reply = book();
  const api = mockStory(t, reply);
  for (const change of [
    (b) => (b.spreads.at(-1).rightText = "x".repeat(maxSceneText + 1)),
    (b) => b.spreads.fill(b.spreads[0]),
    (b) => b.spreads.slice(0, 9).forEach((s) => (s.rightText = "One more star!")),
    (b) => (b.spreads[3].imagePrompt = "KIT COUNTS 1 STARS!!"),
    (b) => b.spreads.forEach((s) => (s.rightText = "One more star!")),
    (b) => b.spreads.forEach((s) => (s.imagePrompt = s.imagePrompt.replace("Kit", "Kitten"))),
    (b) => (b.spreads[3].rightText = "Scene 4: Kit jumps."),
  ]) {
    Object.assign(reply, book());
    change(reply);
    const before = api.mock.callCount();
    await assert.rejects(generateStoryWithOpenAI(params), /invalid picture book/);
    assert.equal(api.mock.callCount(), before + 2);
  }
});

test("picture ideas follow the facing passage, disappear on edits and return on undo", async (t) => {
  const reply = book();
  mockStory(t, reply);
  const { pages } = await generateStoryWithOpenAI(params);
  const ideas = pictureIdeas(pages);
  assert.equal(ideas.length, 11);
  for (const [i, idea] of ideas.entries()) {
    const { rightText, imagePrompt } = reply.spreads[i];
    assert.equal(currentPicture(idea, rightText), imagePrompt);
    assert.equal(currentPicture(idea, "Something else."), undefined);
    assert.equal(currentPicture(idea, rightText), imagePrompt);
  }
});

test("the independent editor fixes the setup and payoff in place with matching art", async (t) => {
  const reply = book();
  const setup = {
    sceneNumber: 1,
    rightText: "Kit pinned the silver blanket to the chairs. One corner kept slipping.",
    imagePrompt: "Kit catches the blanket with a hand just below a star-shaped patch.",
  };
  const payoff = {
    sceneNumber: 11,
    rightText: "The corner slipped again. This time Kit let it fall. The moon tucked Kit in.",
    imagePrompt: "Kit curls up under the silver blanket with the star patch against one cheek.",
  };
  reply.spreads[0].rightText = "x".repeat(maxSceneText + 1);
  reply.spreads[0].imagePrompt = reply.spreads[1].imagePrompt;
  const correction = review(reply, payoff, setup);
  const api = mockStory(t, reply, correction);
  const { pages, exchange } = await generateStoryWithOpenAI(params);
  assert.equal(api.mock.callCount(), 2);
  assert.equal(pages[0].textContent, params.title);
  assert.equal(pages[23].textContent, brief.dedication);
  assert.deepEqual(JSON.parse(exchange.output).editor.input.issues, [
    "Shorten scene 1 to at most " + maxSceneText + " characters.",
    "Scenes 1 and 2 share a picture.",
  ]);
  for (const edit of [setup, payoff]) {
    const left = edit.sceneNumber * 2 - 1;
    assert.equal(pages[left].imagePrompt, edit.imagePrompt);
    assert.equal(pages[left].textContent, "");
    assert.equal(pages[left + 1].textContent, edit.rightText);
  }
  assert.equal(pages[4].textContent, reply.spreads[1].rightText);
  assert.deepEqual(JSON.parse(exchange.output).editor.output, correction);
  assert.deepEqual(JSON.parse(exchange.output).writer, reply);
});

test("a partial, unsafe or unapproved edit never falls back to the writer", async (t) => {
  const response = review(book());
  const api = mockStory(t, book(), response);
  for (const invalidate of [
    (r) => (r.ready = false),
    (r) => r.scenes.pop(),
    (r) => r.scenes.reverse(),
    (r) => (r.scenes[1] = r.scenes[0]),
    (r) => (r.scenes[1].sceneNumber = 24),
    (r) => (r.scenes[1].decision = "skip"),
    (r) => (r.scenes[1].decision = "revise"),
    (r) => (r.scenes[1].rightText = "hidden edit"),
    (r) => (r.scenes[0].imagePrompt = ""),
    (r) => (r.scenes[0].rightText = "x".repeat(maxSceneText + 1)),
    (r) => (r.scenes[0].rightText = "Email contact@example.org"),
    (r) => (r.scenes[0].imagePrompt = "Email contact@example.org"),
    (r) => (r.scenes[0].imagePrompt = book().spreads[1].imagePrompt),
    (r) => (r.scenes[0].leftText = "spill"),
  ]) {
    Object.assign(response, review(book(), { sceneNumber: 1, ...book().spreads[0] }));
    invalidate(response);
    const before = api.mock.callCount();
    await assert.rejects(generateStoryWithOpenAI(params), /invalid picture book|moderation/);
    assert.equal(api.mock.callCount(), before + 2);
  }
});

test("a refused review can resume with the saved writer output only for the same input", async (t) => {
  const calls = [];
  let saved;
  const save = async (draft) => {
    saved = draft;
  };
  t.mock.method(globalThis, "fetch", async (_, init) => {
    const payload = JSON.parse(init.body);
    const editing = payload.text.format.name === "picture_book_review";
    calls.push(editing ? "editor" : "writer");
    if (editing) assert.deepEqual(JSON.parse(saved.output), book());
    return Response.json({
      status: "completed",
      output: [
        {
          type: "message",
          content:
            calls.length === 2
              ? [{ type: "refusal" }]
              : [{ type: "output_text", text: JSON.stringify(editing ? review(book()) : book()) }],
        },
      ],
    });
  });
  await assert.rejects(generateStoryWithOpenAI(params, undefined, { save }), /couldn’t complete/);
  await generateStoryWithOpenAI(params, undefined, { save, previous: saved });
  await generateStoryWithOpenAI({ ...params, preferences: { ...brief, age: 6 } }, undefined, {
    save,
    previous: saved,
  });
  assert.deepEqual(calls, ["writer", "editor", "editor", "writer", "editor"]);
  const previous = { ...saved, input: JSON.stringify(params) };
  const unsafe = JSON.parse(previous.output);
  unsafe.spreads[0].rightText = "Email contact@example.org";
  previous.output = JSON.stringify(unsafe);
  await assert.rejects(
    generateStoryWithOpenAI(params, undefined, { save, previous }),
    /moderation/,
  );
  assert.equal(calls.length, 5);
});

test("a missing companion is flagged for the editor and restored in the facing picture", async (t) => {
  const reply = book();
  const scene = {
    sceneNumber: 4,
    rightText: "Paws up! Socks caught a falling star.",
    imagePrompt: "Kit dangles a silver star above Socks, who reaches from the blanket fort.",
  };
  mockStory(t, reply, review(reply, scene));
  const { pages, exchange } = await generateStoryWithOpenAI({
    ...params,
    characters: [
      ...params.characters,
      { name: "Socks", role: "supporting", description: "Family cat" },
    ],
  });
  assert.match(JSON.parse(exchange.output).editor.input.issues[0], /Character 2 .*missing/);
  assert.deepEqual(pictureIdeas(pages)[3], { text: scene.rightText, picture: scene.imagePrompt });
});

test("the review must connect every final passage and picture, including turns affected by an edit", async (t) => {
  const reply = book();
  const edit = {
    sceneNumber: 7,
    rightText: "A silver corner tickled Kit’s nose.",
    imagePrompt: "Kit sneezes as the corner slips off the chair.",
  };
  const response = review(reply, edit);
  mockStory(t, reply, response);
  const { pages } = await generateStoryWithOpenAI(params);
  assert.equal(pages[13].visualState, response.continuity[6].visualState);
  assert.equal(pages[14].visualState, undefined);
  for (const breakLink of [
    (c) => c.pop(),
    (c) => c.reverse(),
    (c) => (c[0].previousCue = "An invented backstory"),
    (c) => (c[7].previousCue = reply.spreads[6].rightText),
    (c) => (c[7].previousCue = "nosey"),
    (c) => (c[4].action = ""),
    (c) => (c[3].turn = "OK."),
    (c) => c.forEach((s) => (s.action = "They keep moving.")),
    (c) => c.forEach((s) => (s.turn = "The reader wants to know more.")),
    (c) => (c[10].turn = " "),
    (c) => (c[7].visualState = "Contact me at test@example.org"),
    (c) => (c[4].visualState = " "),
    (c) => c.forEach((s) => (s.visualState = "same as before")),
    (c) => (c[4].unresolved = ["unmotivated_action"]),
    (c) => (c[5].unresolved = ["visual_jump"]),
    (c) => (c[6].unresolved = ["picture_mismatch"]),
    (c) => (c[10].unresolved = ["missing_payoff"]),
    (c) => delete c[1].unresolved,
  ]) {
    response.continuity = review(reply, edit).continuity;
    breakLink(response.continuity);
    await assert.rejects(generateStoryWithOpenAI(params), /invalid picture book review/);
  }
  delete response.continuity;
  await assert.rejects(generateStoryWithOpenAI(params), /invalid picture book review/);
});

test("the illustrator gets earlier context without stale staging or future reveals", async () => {
  const { sceneContinuity } = await import("../convex/lib/bookLayout");
  const pages = [{ pageType: "title", pageNumber: 1 }];
  for (const [i, action] of [
    "The quilt slips.",
    "Kit ducks.",
    "Stars appear.",
    "The fort falls.",
  ].entries()) {
    pages.push({
      pageNumber: 2 * i + 2,
      pageType: "story",
      textContent: "",
      imagePrompt: "Picture " + i,
      visualState: "Pose " + i,
      plannedText: action,
    });
    pages.push({ pageNumber: 2 * i + 3, pageType: "story", textContent: action });
  }
  const original = sceneContinuity(pages, 6, true);
  assert.equal(original.context.earlierScenes[0].visualState, "Pose 0");
  assert.equal(original.context.previousText, "Kit ducks.");
  assert.equal(original.context.visualState, "Pose 2");
  assert.equal(original.context.nextText, "The fort falls.");
  assert.doesNotMatch(JSON.stringify(original), /Pose 3|Picture 3/);
  pages[4].textContent = "Kit jumps.";
  assert.equal(sceneContinuity(pages, 4, true).picture, undefined);
  const later = sceneContinuity(pages, 6, true).context;
  assert.equal(later.visualState, undefined);
  assert.equal(later.previousText, "Kit jumps.");
  assert.doesNotMatch(JSON.stringify(later), /Pose 1|Pose 2|ducks/);
  assert.equal(sceneContinuity(pages, 8, true).context.nextText, undefined);
  pages[4].textContent = "Kit ducks.";
  assert.deepEqual(sceneContinuity(pages, 6, true), original);
});
