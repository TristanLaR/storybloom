import {
  scenePagesFor,
  storyArc,
  type StoryPart,
  type StoryPattern,
} from "../../../../convex/lib/storyArc";
import { BOOK_SPECS } from "../../../../convex/lib/config";

// The cover is separate from the manuscript. Index zero is the left side of the first scene.
export const spreads = [
  { label: "Front cover", lines: [] as number[] },
  ...Array.from({ length: BOOK_SPECS.storySpreads }, (_, i) => {
    const { left, right } = scenePagesFor(i + 1);
    return { label: "Pages " + left + "–" + right, lines: [left - 2, right - 2] };
  }),
  { label: "Dedication", lines: [BOOK_SPECS.totalPages - 2] },
];

export function spreadForLine(index: number) {
  return Math.floor(index / 2) + 1;
}

export function firstEmptySpread(text: string[]) {
  return spreads.findIndex(({ lines }) => lines.length === 2 && !text[lines[1]]?.trim());
}

// Keep the map useful for revision even if the family rewrites a scene.
const guidance: Record<
  StoryPattern,
  Partial<Record<StoryPart, { title: string; question: string }>>
> = {
  classic: {},
  circle: {
    opening: { title: "The beginning", question: "What familiar moment starts the story?" },
    obstacle: { title: "A little change", question: "What feels different this time?" },
    choice: { title: "Winding down", question: "Where does the story start to quiet down?" },
    payoff: { title: "Full circle", question: "How does the ending echo the beginning?" },
  },
  mystery: {
    opening: { title: "The mystery", question: "What makes you curious?" },
    obstacle: { title: "The clues", question: "Which clues could a reader spot?" },
    choice: { title: "A discovery", question: "How do the clues fit together?" },
    payoff: { title: "The answer", question: "Does the answer explain the first surprise?" },
  },
  connection: {
    obstacle: { title: "New feelings", question: "What feeling can you see in the actions?" },
    choice: { title: "A small step", question: "What helps things begin to change?" },
  },
  celebration: {
    obstacle: { title: "Getting ready", question: "What makes this occasion personal?" },
    choice: { title: "The big moment", question: "How does the hero take part?" },
  },
  three: {
    obstacle: { title: "Once more", question: "What might a reader guess comes next?" },
    choice: { title: "The surprise", question: "What makes this time different?" },
  },
  cumulative: {
    opening: { title: "The beginning", question: "What catches your hero’s attention?" },
    obstacle: { title: "A pattern", question: "What changes each time the pattern repeats?" },
    choice: { title: "Coming together", question: "How do the pieces fit together?" },
  },
  journey: {
    obstacle: { title: "The challenge", question: "What makes the journey tricky?" },
    choice: { title: "A way forward", question: "How does an earlier discovery help?" },
  },
};

// Use the current words, so jumping around never depends on a stale AI summary.
export function mapScenes(text: string[], pattern: StoryPattern = "classic") {
  return storyArc.map((part) => ({
    ...part,
    title: guidance[pattern][part.id]?.title ?? part.title,
    range: scenePagesFor(part.first).left + "–" + scenePagesFor(part.last).right,
    scenes: Array.from({ length: part.last - part.first + 1 }, (_, i) => {
      const spread = part.first + i;
      const index = spreads[spread].lines[1];
      return { spread, page: index + 2, excerpt: text[index]?.trim().replace(/\s+/g, " ") || "" };
    }),
  }));
}

export function storyQuestion(part: StoryPart, name?: string, pattern: StoryPattern = "classic") {
  const question = guidance[pattern][part]?.question;
  if (question) return question;
  const hero = name?.trim() || "your hero";
  switch (part) {
    case "opening":
      return "What does " + hero + " want to do?";
    case "obstacle":
      return "What gets in the way?";
    case "choice":
      return "What does " + hero + " try differently?";
    case "payoff":
      return "What changed for " + hero + " by the end?";
  }
}
