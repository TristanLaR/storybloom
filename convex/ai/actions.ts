"use node";

import { internal } from "../_generated/api";
import { characterGuide } from "./characterGuide";
import { renderIllustration } from "./illustrations";
import { quickModerationCheck } from "../moderation/contentFilter";
import { photoError } from "../lib/photoLimits";
import { internalAction } from "../_generated/server";
import { v } from "convex/values";
import { writeStory } from "./story";
import { storyPreferences, storyDraft } from "../lib/storyPreferences";

export const generateStory = internalAction({
  args: {
    jobId: v.optional(v.id("generationJobs")),
    pendingStory: v.optional(storyDraft),
    title: v.string(),
    preferences: v.optional(storyPreferences),
    theme: v.string(),
    mood: v.string(),
    artStyle: v.string(),
    authorName: v.optional(v.string()),
    characters: v.array(
      v.object({
        name: v.string(),
        role: v.union(v.literal("main"), v.literal("supporting")),
        description: v.string(),
        illustrationNotes: v.optional(v.string()),
        relationship: v.optional(v.string()),
      }),
    ),
    setting: v.object({
      primary: v.string(),
      timeOfDay: v.optional(v.string()),
      season: v.optional(v.string()),
      additionalNotes: v.optional(v.string()),
    }),
  },
  handler: async (ctx, { jobId, pendingStory, ...args }): ReturnType<typeof writeStory> =>
    writeStory(
      args,
      undefined,
      jobId
        ? {
            previous: pendingStory,
            async save(draft) {
              await ctx.runMutation(internal.books.internalMutations.beginStoryReview, {
                jobId,
                draft,
              });
            },
          }
        : undefined,
    ),
});

// One square portrait per new character. The original photos remain the
// references for the book, whose art style is chosen independently.
export const paintPortrait = internalAction({
  args: { templateId: v.id("characterTemplates"), attempt: v.number() },
  handler: async (ctx, args): Promise<void> => {
    const template = await ctx.runMutation(
      internal.characters.internalMutations.claimPortrait,
      args,
    );
    if (!template) return;
    let portraitId;
    try {
      const { name, relationship, appearance, illustrationNotes, description, age, pronouns } =
        template;
      if (
        ![name, relationship, appearance, illustrationNotes, description].every(
          (value) => !value || quickModerationCheck(value).isClean,
        )
      )
        throw new Error("Check the character details.");
      const references = await Promise.all(
        (template.photoIds ?? []).map(async (id) => {
          const file = await ctx.storage.get(id);
          if (!file || photoError(file)) throw new Error("Photo unavailable.");
          return file;
        }),
      );
      const [portrait] = await renderIllustration({
        operation: "illustrate",
        style: "Watercolor",
        size: "1K",
        characterGuide: characterGuide(),
        characters: [
          {
            name,
            relationship,
            appearance,
            illustrationNotes,
            description,
            age,
            pronouns,
            references,
          },
        ],
        prompt: [
          `A solo portrait of ${JSON.stringify(name)} from Character 1. Draw exactly one subject alone against pale blue painted paper. Use broad color shapes with soft crayon edges.`,
          "For a toy or pet, show the whole subject on its own, including distinctive ears, paws and markings. Reconstruct obscured parts from visible clues. No person, hands or human face anywhere in a toy or pet portrait.",
          "Only for a human subject, show the whole head and clothed shoulders with a lively expression. Frame wide enough to show requested outfit details and accessories. Omit unrelated subjects, objects and scenery. Never recreate the photo scene or the style example.",
        ].join(" "),
      });
      portraitId = await ctx.storage.store(portrait);
    } catch {
      // The UI offers a manual retry. Never log personal details or repeat the request here.
    }
    await ctx.runMutation(internal.characters.internalMutations.finishPortrait, {
      ...args,
      portraitId,
    });
  },
});
