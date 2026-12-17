import type { StoryPreferences } from "./storyPreferences";

// One-based scene ranges. Only the illustrated spreads belong to the story.
// The writer and the editor use the same boundaries, regardless of genre.
export const storyArc = [
  { id: "opening", first: 1, last: 3, title: "The beginning" },
  { id: "obstacle", first: 4, last: 6, title: "What changes" },
  { id: "choice", first: 7, last: 9, title: "A turning point" },
  { id: "payoff", first: 10, last: 11, title: "The ending" },
] as const;

export type StoryPart = (typeof storyArc)[number]["id"];
export type StoryBrief = Pick<StoryPreferences, "genres" | "moods" | "goals"> &
  Partial<Pick<StoryPreferences, "age" | "voice">>;

export function scenePagesFor(spread: number) {
  return { left: 2 * spread, right: 2 * spread + 1 };
}

// A blend still has one plot. A mystery needs room for a fair solution, while
// bedtime, humor and emotional care can also shape how any plot is told.
export function storyProfile({ age, genres, goals, moods, voice }: StoryBrief) {
  const wants = (...options: string[]) => options.some((option) => goals.includes(option));
  const gentle = wants(
    "Say goodbye",
    "Cope with worries",
    "Manage anger",
    "Handle a change",
    "Welcome a sibling",
    "Move to a new home",
    "Face a fear",
    "Start school",
  );
  const bedtime = genres.includes("Bedtime") || wants("Wind down for bed", "Sleep on my own");
  const silly = genres.includes("Silly story") || moods.includes("Silly");

  function pattern(): StoryPattern {
    if (genres.includes("Mystery")) return "mystery";
    if (bedtime) return "circle";
    if (gentle) return "connection";
    if (genres.includes("Birthday") || wants("Celebrate a milestone")) return "celebration";
    if (genres.includes("Silly story")) return "three";
    if (
      genres.includes("Friendship") ||
      wants("Make friends", "Learn to share", "Find my voice", "Be myself", "Explore feelings")
    )
      return "connection";
    if (
      genres.some((kind) =>
        ["Adventure", "Time travel", "Fairy tale", "Superheroes", "Sports"].includes(kind),
      )
    )
      return "journey";
    if (silly) return "three";
    if (
      (age !== undefined && age < 3) ||
      voice === "Repeating refrain" ||
      wants("Learn something") ||
      moods.includes("Curious")
    )
      return "cumulative";
    return "classic";
  }
  return { pattern: pattern(), bedtime, silly, gentle };
}

export type StoryPattern =
  | "classic"
  | "journey"
  | "mystery"
  | "circle"
  | "three"
  | "cumulative"
  | "connection"
  | "celebration";
