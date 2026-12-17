import type { MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";

// Preview images belong only to this draft. Checkout uploads a separate book copy.
export async function deleteDraft(ctx: MutationCtx, draft: Doc<"plannerDrafts">) {
  const rows = await ctx.db
    .query("creations")
    .withIndex("by_owner_draft", (q) => q.eq("userId", draft.userId).eq("draftKey", draft.key))
    .collect();
  for (const item of rows) {
    for (const id of item.images) await ctx.storage.delete(id);
    await ctx.db.delete(item._id);
  }
  await ctx.db.delete(draft._id);
}
