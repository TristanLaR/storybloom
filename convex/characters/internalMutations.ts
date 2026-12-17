import { activePortrait } from "./portraits";
import { internalMutation } from "../_generated/server";
import { v } from "convex/values";

export const updateCharacterStylePrompt = internalMutation({
  args: {
    characterId: v.id("characters"),
    aiStylePrompt: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.characterId, {
      aiStylePrompt: args.aiStylePrompt,
    });
  },
});

const attemptArgs = { templateId: v.id("characterTemplates"), attempt: v.number() };

export const claimPortrait = internalMutation({
  args: attemptArgs,
  handler: async (ctx, { templateId, attempt }) => {
    const template = await ctx.db.get(templateId);
    if (!template || !activePortrait(template, attempt) || template.portraitStatus !== "queued")
      return null;
    await ctx.db.patch(templateId, { portraitStatus: "drawing" });
    return template;
  },
});

export const finishPortrait = internalMutation({
  args: { ...attemptArgs, portraitId: v.optional(v.id("_storage")) },
  handler: async (ctx, { templateId, attempt, portraitId }) => {
    const template = await ctx.db.get(templateId);
    if (!activePortrait(template, attempt)) {
      if (portraitId && portraitId !== template?.portraitId) await ctx.storage.delete(portraitId);
      return;
    }
    // Keep the original available throughout a restyle, including a failed attempt.
    if (!portraitId) {
      await ctx.db.patch(templateId, { portraitStatus: "failed" });
      return;
    }
    await ctx.db.patch(templateId, {
      portraitId,
      portraitStyle: "storybook-solo",
      portraitStatus: undefined,
    });
    if (!template) throw new Error("Character unavailable.");
    const {
      userId,
      name,
      relationship,
      age,
      pronouns,
      appearance,
      description,
      illustrationNotes,
    } = template;
    // Keep even pre-history portraits when the user changes styles.
    if (template.portraitId && template.portraitId !== portraitId) {
      const previous = await ctx.db
        .query("creations")
        .withIndex("by_template", (q) => q.eq("templateId", templateId))
        .first();
      if (!previous)
        await ctx.db.insert("creations", {
          userId,
          templateId,
          title: name,
          kind: "portrait",
          images: [template.portraitId],
        });
    }
    await ctx.db.insert("creations", {
      userId,
      templateId,
      title: name,
      kind: "portrait",
      images: [portraitId],
      input: JSON.stringify({
        name,
        relationship,
        age,
        pronouns,
        appearance,
        description,
        illustrationNotes,
      }),
    });
  },
});
