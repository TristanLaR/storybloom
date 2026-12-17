import { dedicationLimit } from "./bookLayout";
import { genres, settings, moodNames, goals, styles, readers, voices } from "./storyOptions";
import { detailPhotoLimit, detailLabelLimit } from "./photoLimits";
import { v, type Infer } from "convex/values";
import { detectPromptInjection, quickModerationCheck } from "../moderation/contentFilter";

// Server-side checkpoint between the writer and the independent editor.
export const storyDraft = v.object({ input: v.string(), output: v.string() });

export const storyPreferences = v.object({
  age: v.number(),
  reader: v.string(),
  voice: v.string(),
  pronouns: v.string(),
  genres: v.array(v.string()),
  places: v.array(v.string()),
  moods: v.array(v.string()),
  goals: v.array(v.string()),
  details: v.string(),
  visualDetails: v.optional(v.array(v.string())),
  dedication: v.string(),
});
export type StoryPreferences = Infer<typeof storyPreferences>;

export function checkPreferences(p: StoryPreferences) {
  const groups = [p.genres, p.places, p.moods, p.goals];
  if (
    !Number.isInteger(p.age) ||
    p.age < 0 ||
    p.age > 120 ||
    groups.some((items) => !items.length) ||
    p.genres.length > genres.length + 1 ||
    p.places.length > settings.length + 1 ||
    p.goals.length > goals.length + 1 ||
    p.moods.length > moodNames.length + 1 ||
    p.moods.some((m) => !m.trim()) ||
    p.dedication.length > dedicationLimit ||
    p.details.length > 900 ||
    (p.visualDetails?.length ?? 0) > detailPhotoLimit ||
    p.visualDetails?.some((label) => !label.trim() || label.length > detailLabelLimit) ||
    !readers.includes(p.reader) ||
    !voices.includes(p.voice) ||
    [p.pronouns, ...groups.flat()].some((s) => s.length > 100) ||
    [p.details, p.dedication, p.pronouns, ...(p.visualDetails ?? []), ...groups.flat()].some(
      (s) => detectPromptInjection(s).detected || !quickModerationCheck(s).isClean,
    )
  ) {
    throw new Error("Check the reader age and story details.");
  }
}

// The original wizard used a smaller set of style and mood names.
export const artStyle = v.union(
  v.literal("watercolor"),
  v.literal("cartoon"),
  v.literal("classic"),
  v.literal("whimsical"),
  v.literal("pastel"),
  v.literal("bold"),
  ...styles.map((style) => v.literal(style)),
);
export const mood = v.union(
  v.literal("Custom"),
  v.literal("lighthearted"),
  v.literal("gentle"),
  v.literal("exciting"),
  v.literal("educational"),
  ...moodNames.map((name) => v.literal(name)),
);

export const artIssues = v.array(v.object({ sceneNumber: v.number(), issue: v.string() }));
