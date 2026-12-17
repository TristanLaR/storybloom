import { BOOK_SPECS } from "./config";

// A scene retains the space for both former text blocks and the break between them.
export const maxSceneText = 2 * BOOK_SPECS.maxTextPerPage + 1;

export const dedicationLimit = 240;
export const bookCredit = "Made with StoryBloom.com";
export const scenePages = BOOK_SPECS.storySpreads * 2;
// Older drafts may have an extra closing line that belongs with the final scene.
export const maxLastScene = maxSceneText + 1 + BOOK_SPECS.maxTextPerPage;

export function isTextPage(page: { pageType: string; pageNumber: number }, pictureAndText = false) {
  return pictureAndText && (page.pageType !== "story" || page.pageNumber % 2 === 1);
}

// Manuscripts omit page 1. Move older drafts' prose to the facing page without
// losing edits. An unpaired line is handled separately by editorDraft.
export function facingManuscript(text: string[]) {
  const next = text.slice();
  for (let i = 0; i < next.length - 1; i += 2) {
    if (!next[i]) continue;
    next[i + 1] = [next[i], next[i + 1]].filter((line) => line.trim()).join("\n");
    next[i] = "";
  }
  return next;
}

// Only older inputs have a 23rd story line. Keep its ending with the final
// illustration, and reserve the last editor slot for the family's own words.
export function editorDraft(text: string[], dedication = "") {
  const scenes = facingManuscript(text.slice(0, scenePages));
  const ending = text[scenePages];
  if (ending?.trim()) {
    const last = scenes[scenePages - 1];
    scenes[scenePages - 1] = [last, ending].filter(Boolean).join("\n");
  }
  return [...scenes, dedication];
}

export function pageTextLimit(pageNumber: number) {
  if (pageNumber === BOOK_SPECS.totalPages) return dedicationLimit;
  return pageNumber === BOOK_SPECS.totalPages - 1 ? maxLastScene : maxSceneText;
}

// Each sketch description belongs to one particular version of the facing words.
// Keep it through undo and reload, but never present a stale scene as current.
export type PictureIdea = { text: string; picture: string };

export function pictureIdeas(
  pages: {
    pageNumber: number;
    pageType: string;
    imagePrompt: string;
    textContent: string;
    plannedText?: string;
  }[],
): PictureIdea[] {
  return pages
    .filter((page) => page.pageType === "story" && page.pageNumber % 2 === 0)
    .map((page) => ({
      text: page.plannedText ?? pages[page.pageNumber]?.textContent ?? "",
      picture: page.imagePrompt,
    }));
}

export function currentPicture(idea: PictureIdea | undefined, text: string) {
  return idea && idea.text.trim() === text.trim() ? idea.picture : undefined;
}

// Give the illustrator only what has happened so far. A family edit invalidates
// dependent staging notes, even if a later page's own words haven't changed.
type ScenePage = {
  pageNumber: number;
  pageType: string;
  textContent: string;
  plannedText?: string;
  imagePrompt: string;
  visualState?: string;
};

export function sceneContinuity(pages: ScenePage[], pageNumber: number, pictureAndText: boolean) {
  const start = pageNumber - (pageNumber % 2);
  const scenes = [];
  let changed = false;
  for (let n = 2; n <= start; n += 2) {
    const left = pages[n - 1],
      right = pages[n];
    if (
      left?.pageType !== "story" ||
      right?.pageType !== "story" ||
      left.pageNumber !== n ||
      right.pageNumber !== n + 1
    )
      throw new Error("Missing story pair.");
    const passage = pictureAndText
      ? right.textContent
      : [left.textContent, right.textContent].filter(Boolean).join(" ");
    const edited = left.plannedText !== undefined && left.plannedText.trim() !== passage.trim();
    changed ||= edited;
    scenes.push({
      sceneNumber: n / 2,
      passage,
      visualState: changed ? undefined : left.visualState,
      picture: edited ? undefined : left.imagePrompt,
    });
  }
  const current = scenes.at(-1)!;
  const nextLeft = pages[start + 1],
    nextRight = pages[start + 2];
  const nextText =
    nextLeft?.pageType === "story" && nextRight?.pageType === "story"
      ? [nextLeft.textContent, nextRight.textContent].filter(Boolean).join(" ")
      : undefined;
  return {
    picture: current.picture,
    context: {
      sceneNumber: current.sceneNumber,
      previousText: scenes.at(-2)?.passage,
      nextText,
      earlierScenes: scenes.slice(0, -1).map(({ sceneNumber, passage, visualState }) => ({
        sceneNumber,
        passage,
        visualState,
      })),
      visualState: current.visualState,
    },
  };
}
