"use node";

import { v } from "convex/values";
import { action, internalAction, type ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { checkArtwork } from "../ai/artReview";
import { characterGuide } from "../ai/characterGuide";
import {
  getReferences,
  getDetailReferences,
  renderIllustration,
  type Operation,
} from "../ai/illustrations";
import { BOOK_SPECS } from "../lib/config";
import { sceneContinuity } from "../lib/bookLayout";
import { renderTier } from "../lib/renderAccess";
import { detectPromptInjection, quickModerationCheck } from "../moderation/contentFilter";

export const generateBook = action({
  args: { bookId: v.id("books") },
  handler: async (ctx, { bookId }): Promise<Id<"generationJobs">> =>
    ctx.runMutation(internal.books.internalMutations.startRender, { bookId, type: "story" }),
});

async function runRender(
  ctx: ActionCtx,
  jobId: Id<"generationJobs">,
  revision?: {
    pageId?: Id<"pages">;
    operation: Operation;
    prompt?: string;
    layerId?: Id<"_storage">;
  },
) {
  const mutations = internal.books.internalMutations;
  const stored: Id<"_storage">[] = [];
  try {
    const state = await ctx.runQuery(internal.books.internalQueries.renderContext, { jobId });
    if (!state) return;
    const { book, pages, cast, size } = state;
    if (!pages.length && !revision) {
      const input = {
        title: book.title,
        theme: book.theme,
        preferences: book.preferences,
        mood: book.preferences?.moods[0] ?? book.mood,
        artStyle: book.artStyle,
        authorName: book.authorName,
        setting: book.setting,
        characters: cast.map(({ name, description, illustrationNotes, role, relationship }) => ({
          name,
          description,
          illustrationNotes,
          role,
          relationship,
        })),
      };
      const story = await ctx.runAction(internal.ai.actions.generateStory, {
        ...input,
        jobId,
        pendingStory: book.pendingStory,
      });
      await ctx.runMutation(mutations.saveStory, {
        jobId,
        input: story.exchange?.input ?? JSON.stringify(input),
        output: story.exchange?.output,
        coverPrompt: story.coverPrompt,
        pages: story.pages.map(
          ({ pageNumber, pageType, textPosition, textContent, imagePrompt, visualState }) => ({
            pageNumber,
            pageType,
            textPosition,
            textContent,
            imagePrompt,
            visualState,
          }),
        ),
      });
      return;
    }
    if (
      !revision &&
      (pages.length !== BOOK_SPECS.totalPages ||
        pages.some((p, index) => p.pageNumber !== index + 1))
    )
      throw new Error("Missing story pages.");
    const paired = book.pairedSpreads && !revision;
    const needsArt = (p: (typeof pages)[number]) => !p.imageId || renderTier(p.imageSize) !== size;
    // Only older panoramic spreads need an image on both sides.
    const page = revision
      ? pages.find((p) => p._id === revision.pageId)
      : paired
        ? pages.find(
            (p, i) =>
              p.pageType === "story" &&
              p.pageNumber % 2 === 0 &&
              (needsArt(p) || (!book.pictureAndText && needsArt(pages[i + 1]))),
          )
        : pages.find(needsArt);
    if (!page && !revision && book.previewCoverId) {
      await ctx.runMutation(mutations.saveArtwork, {
        jobId,
        images: [book.previewCoverId],
        operation: "illustrate",
      });
      return;
    }
    const spread = !!(paired && page && !book.pictureAndText);
    if (revision?.pageId && !page) throw new Error("Page not found.");
    const operation = revision?.operation ?? "illustrate";
    const layer = page?.layers?.find((l) => l.imageId === revision?.layerId);
    const sourceId = revision?.layerId ? layer?.imageId : page ? page.imageId : book.coverImageId;
    // A spread may borrow only earlier art. Use the cover as a second,
    // stable design reference when the previous picture has a different cast.
    const scene =
      page?.pageType === "story" && book.pairedSpreads
        ? sceneContinuity(pages, page.pageNumber, !!book.pictureAndText)
        : undefined;
    const prior = scene
      ? pages.slice(0, (scene.context.sceneNumber - 1) * 2 + 1)
      : page
        ? pages.slice(0, page.pageNumber - 1)
        : pages;
    const priorArt = prior.filter((p) => p.pageType === "story" && !needsArt(p));
    const earlierArt = priorArt.at(-1)?.imageId;
    const designId = book.previewCoverId ?? priorArt[0]?.imageId;
    const styleId = earlierArt ?? book.previewCoverId;
    const facing = (spread || book.pictureAndText) && page ? pages[page.pageNumber] : undefined;
    const prompt =
      revision?.prompt ||
      (page
        ? book.pictureAndText && facing
          ? [
              scene ? scene.picture : page.imagePrompt,
              "Paint one clear instant from the approved sceneText as a full square illustration. The approved words take priority over the plan.",
              "Use previousText to carry forward location, who holds each object, clothing and the emotional state. Change the pose or framing to show what happens now. Use nextText only as a boundary. Never reveal the next event early. No montage, captions, lettering, gutters or space for text.",
            ]
              .filter(Boolean)
              .join(" ")
          : facing
            ? [
                scene ? scene.picture : page.imagePrompt,
                book.preferences &&
                  "Match the actions and props in the approved sceneText and facingText if they differ from the original plan. Draw no letters.",
                page.textContent &&
                  `Leave quiet space at the ${page.textPosition} of the left half for text added later.`,
                facing.textContent &&
                  `Leave quiet space at the ${facing.textPosition} of the right half for text added later.`,
              ]
                .filter(Boolean)
                .join(" ")
            : `${page.imagePrompt}. Leave quieter space at the ${page.textPosition} for text added later.`
        : `Front cover. ${book.coverPrompt || book.title}. Leave space for typeset title and author.`);
    if (!quickModerationCheck(prompt).isClean || detectPromptInjection(prompt).detected) {
      throw new Error("Please change the illustration description.");
    }
    const usePhotos = operation === "illustrate" || operation === "edit";
    const context = {
      title: book.title,
      theme: book.theme,
      setting: book.setting,
      places: book.preferences?.places,
      moods: book.preferences?.moods ?? [book.mood],
      readerAge: book.preferences?.age,
      details: book.preferences?.details,
      visualDetails: book.preferences?.visualDetails,
      sceneText: book.pictureAndText ? facing?.textContent : page?.textContent,
      ...((operation === "illustrate" || operation === "edit") && scene?.context),
      facingText: book.pictureAndText ? undefined : facing?.textContent,
      selectedLayer: layer?.label,
    };
    // Layer operations use the source pixels and named cast without sending
    // unrelated family photos. A full scene also needs the visual references.
    const characters = await getReferences(ctx, cast, usePhotos);
    // Establish the cartoon design once. Following pages and the cover use
    // actual book artwork so they carry forward the same cast and medium.
    const previousPage =
      operation === "illustrate" && styleId ? await ctx.storage.get(styleId) : null;
    const images = await renderIllustration({
      size,
      spread,
      style: book.artStyle,
      operation,
      prompt,
      sceneContext: context,
      characters: characters.map((character, index) => ({
        ...character,
        pronouns: index === 0 ? book.preferences?.pronouns : undefined,
      })),
      details: usePhotos ? await getDetailReferences(ctx, book) : [],
      previousPage: !!previousPage,
      designReference:
        operation === "illustrate" && scene && designId && designId !== styleId
          ? ((await ctx.storage.get(designId)) ?? undefined)
          : undefined,
      styleReference: previousPage ?? undefined,
      characterGuide: operation === "illustrate" && !previousPage ? characterGuide() : undefined,
      source:
        operation !== "illustrate" && sourceId
          ? ((await ctx.storage.get(sourceId)) ?? undefined)
          : undefined,
    });
    for (const image of images) stored.push(await ctx.storage.store(image));
    await ctx.runMutation(mutations.saveArtwork, {
      jobId,
      pageId: page?._id,
      images: stored,
      input: JSON.stringify({
        operation,
        prompt,
        context,
        style: book.artStyle,
        characters: characters.map(
          ({ name, role, relationship, description, illustrationNotes }) => ({
            name,
            role,
            relationship,
            description,
            illustrationNotes,
          }),
        ),
      }),
      operation,
      layerId: revision?.layerId,
      label: revision?.prompt,
    });
  } catch (error) {
    await ctx.runMutation(mutations.failRender, {
      jobId,
      error: "We couldn’t finish this step. Your progress is saved. Please retry.",
    });
    await Promise.allSettled(stored.map((id) => ctx.storage.delete(id)));
    throw error;
  }
}

// Schedule each spread or cover separately to stay within the action timeout.
// Completed images at the right resolution are reused after a retry.
export const renderNext = internalAction({
  args: { jobId: v.id("generationJobs") },
  handler: async (ctx, { jobId }): Promise<void> => runRender(ctx, jobId),
});

export const regeneratePageImage = action({
  args: {
    pageId: v.id("pages"),
    layerId: v.optional(v.id("_storage")),
    newPrompt: v.optional(v.string()),
    operation: v.optional(v.union(v.literal("edit"), v.literal("add"), v.literal("separate"))),
  },
  handler: async (ctx, args): Promise<void> => {
    const page = await ctx.runQuery(internal.pages.queries.getPageInternal, {
      pageId: args.pageId,
    });
    if (!page) throw new Error("Page not found.");
    if (
      args.layerId &&
      (args.operation !== "edit" || !page.layers?.some((l) => l.imageId === args.layerId))
    ) {
      throw new Error("Select a layer to edit.");
    }
    const prompt = args.newPrompt?.trim();
    if (args.operation && !prompt) throw new Error("Describe the change first.");
    if ((prompt?.length ?? 0) > 1000) throw new Error("Use at most 1,000 characters.");
    const jobId = await ctx.runMutation(internal.books.internalMutations.startRender, {
      type: "single_image",
      bookId: page.bookId,
      pageId: page._id,
    });
    await runRender(ctx, jobId, {
      pageId: page._id,
      prompt,
      layerId: args.layerId,
      operation: args.layerId ? "editLayer" : (args.operation ?? (prompt ? "edit" : "illustrate")),
    });
  },
});

export const regenerateCover = action({
  args: { bookId: v.id("books"), newPrompt: v.optional(v.string()) },
  handler: async (ctx, { bookId, newPrompt }): Promise<void> => {
    if ((newPrompt?.length ?? 0) > 1000) throw new Error("Use at most 1,000 characters.");
    const jobId = await ctx.runMutation(internal.books.internalMutations.startRender, {
      type: "cover",
      bookId,
    });
    await runRender(ctx, jobId, {
      operation: newPrompt?.trim() ? "edit" : "illustrate",
      prompt: newPrompt?.trim(),
    });
  },
});

// An unavailable review must never trigger a second image purchase or prevent
// the family from opening the finished book.
export const reviewArtwork = internalAction({
  args: { jobId: v.id("generationJobs") },
  handler: async (ctx, { jobId }): Promise<void> => {
    const mutations = internal.books.internalMutations;
    const snapshot = await ctx.runMutation(mutations.claimArtReview, { jobId });
    if (!snapshot) return;
    const report = await checkArtwork(snapshot.book, snapshot.pages, (id) =>
      ctx.storage.get(id),
    ).catch(() => undefined);
    await ctx.runMutation(mutations.finishArtReview, { jobId, report });
  },
});
