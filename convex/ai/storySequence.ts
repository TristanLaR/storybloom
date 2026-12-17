import { maxSceneText, type PictureIdea } from "../lib/bookLayout";
import { BOOK_SPECS } from "../lib/config";
import { quickModerationCheck } from "../moderation/contentFilter";

function normalize(line: string) {
  return line
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\s]+/gu, " ")
    .trim();
}

// These are observable defects. Leave judgments about pacing, delight and
// whether a quiet pause earns its place to the editor and the family.
export function sequenceIssues(scenes: PictureIdea[], cast: { name: string }[]) {
  const issues: string[] = [];
  const pictures = new Map<string, number>();
  const passages = new Set<string>();
  const heading = /^(?:page|scene|spread)\s+\d+(?:\s*[-–]\s*\d+)?\s*(?:[:.\n]|$)/i;
  for (const [index, scene] of scenes.entries()) {
    const number = index + 1;
    const picture = normalize(scene.picture);
    const words = normalize(scene.text);
    if (!picture || !words || heading.test(scene.text) || heading.test(scene.picture))
      issues.push("Scene " + number + " needs real words and a picture without a heading.");
    if (scene.text.length > maxSceneText)
      issues.push("Shorten scene " + number + " to at most " + maxSceneText + " characters.");
    const duplicate = pictures.get(picture);
    if (duplicate) issues.push("Scenes " + duplicate + " and " + number + " share a picture.");
    pictures.set(picture, number);
    passages.add(words);
  }
  // A refrain may recur between new passages. A majority of copy-pasted
  // pages is a collapsed draft, even when the pictures all differ.
  if (passages.size <= scenes.length / 2)
    issues.push("Too many identical passages. Vary what happens around the refrain.");
  const images = Array.from(pictures.keys());
  for (const [i, person] of cast.entries()) {
    const name = normalize(person.name);
    if (name && !images.some((picture) => (" " + picture + " ").includes(" " + name + " ")))
      issues.push(
        "Character " + (i + 1) + " in the brief is missing from the picture descriptions.",
      );
  }
  return issues;
}

type Spread = { rightText: string; imagePrompt: string; leftText?: string };

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function checkPlan(premises: unknown, chosen: unknown, storyboard: unknown) {
  function distinctLines(lines: unknown, count: number) {
    return (
      Array.isArray(lines) &&
      lines.length === count &&
      lines.every(
        (line) => typeof line === "string" && normalize(line) && quickModerationCheck(line).isClean,
      ) &&
      new Set(lines.map(normalize)).size === count
    );
  }
  if (
    !distinctLines(premises, 3) ||
    (chosen !== 1 && chosen !== 2 && chosen !== 3) ||
    !distinctLines(storyboard, BOOK_SPECS.storySpreads)
  ) {
    throw new Error("OpenAI returned an incomplete or invalid picture book.");
  }
}

// Read the evidence against the *finished* spreads. An edit can break either
// adjacent turn, even when the next decision was "keep".
export function applyStoryReview(draft: Spread[], review: unknown, panorama: boolean) {
  const invalid = new Error("OpenAI returned an incomplete or invalid picture book review.");
  if (
    !record(review) ||
    review.ready !== true ||
    Object.keys(review).length !== (panorama ? 4 : 3) ||
    (panorama && typeof review.closingText !== "string")
  )
    throw invalid;
  const { scenes, continuity } = review;
  if (
    !Array.isArray(scenes) ||
    scenes.length !== draft.length ||
    !Array.isArray(continuity) ||
    continuity.length !== draft.length
  )
    throw invalid;

  const spreads = draft.map((spread, i) => {
    const scene: unknown = scenes[i];
    if (!record(scene) || scene.sceneNumber !== i + 1) throw invalid;
    if (scene.decision === "keep" && Object.keys(scene).length === 2) return spread;
    if (
      scene.decision !== "revise" ||
      Object.keys(scene).length !== (panorama ? 5 : 4) ||
      typeof scene.rightText !== "string" ||
      typeof scene.imagePrompt !== "string" ||
      (panorama && typeof scene.leftText !== "string")
    )
      throw invalid;
    return {
      ...spread,
      rightText: scene.rightText,
      imagePrompt: scene.imagePrompt,
      ...(panorama && { leftText: scene.leftText as string }),
    };
  });

  function note(value: unknown): string {
    if (
      typeof value !== "string" ||
      !normalize(value) ||
      value.length > 500 ||
      !quickModerationCheck(value).isClean
    )
      throw invalid;
    return value.trim();
  }
  // One-word passages are fine as quoted cues. The editor's own notes must
  // describe the connection, not just acknowledge the check.
  function description(value: unknown) {
    const text = note(value);
    if (
      /^(?:ok|yes|none|pass(?:ed)?|n a|same(?: as before)?|no issues|tbd)$/i.test(normalize(text))
    )
      throw invalid;
    return text;
  }
  const actions = new Set<string>();
  const turns = new Set<string>();
  const visualStates = spreads.map((_, i) => {
    const link: unknown = continuity[i];
    if (
      !record(link) ||
      link.sceneNumber !== i + 1 ||
      Object.keys(link).length !== 6 ||
      !Array.isArray(link.unresolved) ||
      link.unresolved.length
    )
      throw invalid;
    if (i === 0) {
      if (link.previousCue !== "") throw invalid;
    } else {
      const previous = spreads[i - 1];
      const words = normalize([previous.leftText, previous.rightText].join(" "));
      const cue = normalize(note(link.previousCue));
      if (!(" " + words + " ").includes(" " + cue + " ")) throw invalid;
    }
    actions.add(normalize(description(link.action)));
    turns.add(normalize(description(link.turn)));
    return description(link.visualState);
  });
  if (
    new Set(visualStates.map(normalize)).size !== draft.length ||
    actions.size <= draft.length / 2 ||
    turns.size <= draft.length / 2
  )
    throw invalid;
  return { spreads, visualStates, ...(panorama && { closingText: review.closingText }) };
}
