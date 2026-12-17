import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { internal } from "../_generated/api";

// Reserve only on explicit creation or a manual request. Loading a library, signing
// in and editing text must never regenerate a portrait.
export async function queuePortrait(
  ctx: MutationCtx,
  template: Doc<"characterTemplates">,
  restyle = false,
) {
  const { _id: templateId, userId } = template;
  if (
    (template.portraitId &&
      (!restyle ||
        template.portraitStyle === "storybook-solo" ||
        (template.portraitStyle === "storybook" && !template.photoIds?.length))) ||
    template.portraitStatus === "queued" ||
    template.portraitStatus === "drawing"
  )
    return;
  if (
    !template.photoIds?.length &&
    !template.appearance?.trim() &&
    !template.illustrationNotes?.trim()
  )
    return;
  if (
    !process.env.OPENAI_API_KEY?.trim() ||
    process.env.OPENAI_API_KEY === "your-openai-project-key"
  ) {
    await ctx.db.patch(templateId, { portraitStatus: "unavailable" });
    return;
  }
  const user = await ctx.db.get(userId);
  if (!user) throw new Error("Account unavailable.");
  const now = Date.now();
  const recent = (user.portraitRequests ?? []).filter((time) => now - time < 600_000);
  if (recent.length >= 12) {
    await ctx.db.patch(templateId, { portraitStatus: "limited" });
    return;
  }
  const attempt = (template.portraitAttempt ?? 0) + 1;
  await ctx.db.patch(userId, { portraitRequests: [...recent, now] });
  await ctx.db.patch(templateId, { portraitStatus: "queued", portraitAttempt: attempt });
  await ctx.scheduler.runAfter(0, internal.ai.actions.paintPortrait, { templateId, attempt });
  // If an action crashes, allow a manual retry without repeating a billable request.
  await ctx.scheduler.runAfter(360_000, internal.characters.internalMutations.finishPortrait, {
    templateId,
    attempt,
  });
}

export function activePortrait(template: Doc<"characterTemplates"> | null, attempt: number) {
  return (
    template &&
    template.portraitAttempt === attempt &&
    template.portraitStyle !== "storybook-solo" &&
    (template.portraitStatus === "queued" || template.portraitStatus === "drawing")
  );
}
