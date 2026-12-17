import { storyDraft } from "./lib/storyPreferences";
import { deleteDraft } from "./lib/deleteDraft";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";
import { action, internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { getAuthenticatedUser } from "./lib/authHelpers";
import {
  draftText,
  readDraft,
  editorStep,
  steps,
  genreNames,
  withComparison,
  type Plan,
} from "../src/components/wizard/planner/plan";
import { editorDraft, scenePages, pageTextLimit } from "./lib/bookLayout";

function lookup(ctx: Pick<QueryCtx, "db">, userId: Id<"users">, key: string) {
  return ctx.db
    .query("plannerDrafts")
    .withIndex("by_owner_key", (q) => q.eq("userId", userId).eq("key", key))
    .unique();
}

function draftTitle(plan: Plan) {
  return (
    plan.title.trim() ||
    (plan.cast[0].name.trim() && plan.cast[0].name.trim() + "’s story") ||
    genreNames(plan).filter(Boolean).join(" + ") ||
    "Untitled story"
  );
}

function prose(lines: string[]) {
  return editorDraft(lines).slice(0, scenePages).filter(Boolean).join("\n\n");
}

export const save = mutation({
  args: { key: v.string(), version: v.number(), data: v.string(), clearCover: v.boolean() },
  handler: async (ctx, { key, version, data, clearCover }) => {
    const { _id: userId } = await getAuthenticatedUser(ctx);
    if (!/^[a-f0-9-]{36}$/.test(key) || data.length > 256000) throw new Error("Invalid draft");
    const draft = readDraft(data);
    if (!draft?.plan.agreed) throw new Error("Invalid draft");
    const { plan, step } = draft;
    // Never accept an arbitrary file ID, a signed URL or another account's identity.
    const clean = draftText({ ...plan, account: undefined, draftCoverId: undefined }, step);
    const current = await lookup(ctx, userId, key);
    if (current?.bookId) throw new Error("This book has moved to your shelf.");
    const title = draftTitle(plan);
    if (
      current &&
      current.data === clean &&
      (!clearCover || !current.coverId) &&
      (current.version === version || version === 0)
    )
      return current.version;
    if ((current?.version ?? 0) !== version) throw new Error("Draft changed in another tab.");
    // A reader flipping between the preview and editor in a second tab
    // has not changed the manuscript or any of the generation inputs.
    const navigationOnly =
      current &&
      (!clearCover || !current.coverId) &&
      current.data ===
        draftText(
          { ...plan, account: undefined, draftCoverId: undefined },
          readDraft(current.data)?.step ?? step,
        );
    const fields = {
      title,
      data: clean,
      version: navigationOnly ? version : version + 1,
      updatedAt: Date.now(),
    };
    if (current) {
      await ctx.db.patch(current._id, {
        ...fields,
        ...(!navigationOnly && { pendingStory: undefined }),
        ...(clearCover && { coverId: undefined }),
      });
    } else {
      await ctx.db.insert("plannerDrafts", { ...fields, userId, key });
      // Adopt existing test drafts, including both sides of a comparison, on first save.
      for (const lines of [
        plan.manuscript,
        ...(plan.previousComparisons ?? []),
        plan.alternateManuscript,
      ]) {
        if (lines)
          await ctx.db.insert("creations", {
            userId,
            draftKey: key,
            kind: "story",
            title,
            text: prose(lines),
            images: [],
          });
      }
    }
    return fields.version;
  },
});

// Review checkpoints never advance the user's version or replace the existing
// manuscript. A different version must not inherit a previous writer's result.
export const beginReview = mutation({
  args: { key: v.string(), version: v.number(), comparison: v.boolean(), draft: storyDraft },
  handler: async (ctx, { key, version, comparison, draft }) => {
    const { _id: userId } = await getAuthenticatedUser(ctx);
    const row = await lookup(ctx, userId, key);
    if (!row || row.bookId || row.version !== version) throw new Error("Draft unavailable");
    if (draft.input.length > 32000 || draft.output.length > 64000) throw new Error("Invalid story");
    await ctx.db.patch(row._id, { pendingStory: { comparison, draft } });
  },
});

export const open = query({
  args: { key: v.string(), reviewForComparison: v.optional(v.boolean()) },
  handler: async (ctx, { key, reviewForComparison }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const row = await lookup(ctx, userId, key);
    if (!row || row.bookId) return null;
    return {
      ...(row.pendingStory &&
        row.pendingStory.comparison === reviewForComparison && {
          pendingStory: row.pendingStory.draft,
        }),
      data: row.data,
      version: row.version,
      coverUrl: row.coverId ? await ctx.storage.getUrl(row.coverId) : null,
    };
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const rows = await ctx.db
      .query("plannerDrafts")
      .withIndex("by_owner_updated", (q) => q.eq("userId", userId))
      .order("desc")
      .filter((q) => q.eq(q.field("bookId"), undefined))
      .collect();
    return await Promise.all(
      rows.map(async (row) => {
        const draft = readDraft(row.data);
        return {
          key: row.key,
          title: row.title,
          updatedAt: row.updatedAt,
          author: draft?.plan.author,
          hero: draft?.plan.cast[0].name,
          stage: draft?.plan.manuscript ? "Read & edit story" : steps[draft?.step ?? 0],
          coverUrl: row.coverId ? await ctx.storage.getUrl(row.coverId) : null,
        };
      }),
    );
  },
});

export const remove = mutation({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const user = await getAuthenticatedUser(ctx);
    const draft = await lookup(ctx, user._id, key);
    if (!draft || draft.bookId) throw new Error("Draft unavailable");
    await deleteDraft(ctx, draft);
  },
});

const preview = {
  key: v.string(),
  version: v.number(),
  kind: v.union(v.literal("story"), v.literal("cover"), v.literal("title")),
  comparison: v.boolean(),
  input: v.string(),
  text: v.optional(v.string()),
  output: v.optional(v.string()),
  manuscript: v.optional(v.array(v.string())),
  pictures: v.optional(v.array(v.object({ text: v.string(), picture: v.string() }))),
};

// The Next preview endpoint authenticates as the owner and saves the actual
// output before returning it. A disconnected browser needn't upload it later.
export const savePreview = action({
  args: { ...preview, jpeg: v.optional(v.bytes()) },
  handler: async (ctx, { jpeg, ...result }): Promise<number> => {
    const userId = await getAuthUserId(ctx);
    if (
      !userId ||
      result.input.length > 32000 ||
      (result.text?.length ?? 0) > 64000 ||
      (result.output?.length ?? 0) > (result.kind === "story" ? 192000 : 96000)
    )
      throw new Error("Invalid preview");
    if ((result.kind === "cover") !== !!jpeg) throw new Error("Missing artwork");
    if (jpeg) {
      const bytes = new Uint8Array(jpeg);
      if (
        jpeg.byteLength > 2 * 1024 * 1024 ||
        bytes[0] !== 255 ||
        bytes[1] !== 216 ||
        bytes[2] !== 255
      )
        throw new Error("Invalid JPEG");
    }
    const coverId = jpeg
      ? await ctx.storage.store(new Blob([jpeg], { type: "image/jpeg" }))
      : undefined;
    try {
      return await ctx.runMutation(internal.drafts.finishPreview, { ...result, userId, coverId });
    } catch (error) {
      if (coverId) await ctx.storage.delete(coverId);
      throw error;
    }
  },
});

export const finishPreview = internalMutation({
  args: { ...preview, userId: v.id("users"), coverId: v.optional(v.id("_storage")) },
  handler: async (
    ctx,
    { userId, key, version, kind, comparison, input, output, text, manuscript, pictures, coverId },
  ) => {
    const row = await lookup(ctx, userId, key);
    const draft = row && readDraft(row.data);
    if (!row || !draft) throw new Error("Missing draft");
    const { plan } = draft;
    let step = draft.step;
    if (kind === "title") {
      if (!text || text.length > 80) throw new Error("Invalid title");
      plan.title = text;
      plan.manuscript = undefined;
      plan.pictures = undefined;
      plan.alternateManuscript = undefined;
      plan.previousComparisons = undefined;
      plan.alternatePictures = undefined;
    } else if (kind === "story") {
      if (
        manuscript?.length !== scenePages ||
        manuscript.some((line, i) => line.length > pageTextLimit(i + 2))
      )
        throw new Error("Invalid story");
      if (
        pictures &&
        (pictures.length !== scenePages / 2 ||
          pictures.some(
            (idea, i) => idea.text !== manuscript[i * 2 + 1] || idea.picture.length > 3000,
          ))
      )
        throw new Error("Invalid scene pictures");
      if (comparison) Object.assign(plan, withComparison(plan, manuscript, pictures));
      else {
        plan.manuscript = manuscript;
        plan.pictures = pictures;
      }
      step = editorStep;
    } else {
      if (!coverId) throw new Error("Missing cover");
      step = steps.length - 1;
    }
    const title = draftTitle(plan);
    await ctx.db.insert("creations", {
      userId,
      draftKey: key,
      title,
      kind,
      input,
      output,
      text: manuscript ? prose(manuscript) : text,
      images: coverId ? [coverId] : [],
    });
    // Preserve late results in history without reverting newer edits.
    if (row.version !== version || row.bookId) return -1;
    await ctx.db.patch(row._id, {
      title,
      data: draftText(plan, step),
      pendingStory: undefined,
      version: version + 1,
      ...(kind === "cover" ? { coverId } : kind === "title" ? { coverId: undefined } : {}),
      updatedAt: Date.now(),
    });
    return version + 1;
  },
});

export const history = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const { _id: userId } = await getAuthenticatedUser(ctx);
    const results = await ctx.db
      .query("creations")
      .withIndex("by_owner", (q) => q.eq("userId", userId))
      .order("desc")
      .paginate(paginationOpts);
    // Do not stream full request payloads, scene prompts or storage IDs into the shelf.
    return {
      ...results,
      page: await Promise.all(
        results.page.map(async ({ _id, _creationTime, title, text, kind, images }) => ({
          _id,
          _creationTime,
          title,
          text,
          kind,
          urls: await Promise.all(images.map((id) => ctx.storage.getUrl(id))),
        })),
      ),
    };
  },
});
