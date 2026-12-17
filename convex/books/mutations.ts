import { deleteDraft } from "../lib/deleteDraft";
import {
  bookPhotoLimit,
  characterPhotoLimit,
  detailPhotoLimit,
  photoError,
} from "../lib/photoLimits";
import { artStyle, mood, storyPreferences, checkPreferences } from "../lib/storyPreferences";
import { mutation } from "../_generated/server";
import { v } from "convex/values";
import { getAuthenticatedUser, verifyBookOwnership } from "../lib/authHelpers";
import {
  validateBookInput,
  validateCharacterInput,
  validateCharactersArray,
  sanitizeString,
  sanitizeOptionalString,
} from "../lib/validation";

export const createBook = mutation({
  args: {
    title: v.string(),
    theme: v.string(),
    themeCategory: v.optional(
      v.union(
        v.literal("adventure"),
        v.literal("friendship"),
        v.literal("family"),
        v.literal("learning"),
        v.literal("bedtime"),
        v.literal("custom"),
      ),
    ),
    artStyle: v.union(
      v.literal("watercolor"),
      v.literal("cartoon"),
      v.literal("classic"),
      v.literal("whimsical"),
      v.literal("pastel"),
      v.literal("bold"),
    ),
    setting: v.object({
      primary: v.string(),
      timeOfDay: v.optional(v.string()),
      season: v.optional(v.string()),
      additionalNotes: v.optional(v.string()),
    }),
    mood: v.union(
      v.literal("lighthearted"),
      v.literal("gentle"),
      v.literal("exciting"),
      v.literal("educational"),
    ),
    authorName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);

    // Validate and sanitize inputs
    validateBookInput({
      title: args.title,
      theme: args.theme,
      authorName: args.authorName,
      setting: args.setting,
    });

    const sanitizedArgs = {
      ...args,
      title: sanitizeString(args.title),
      theme: sanitizeString(args.theme),
      authorName: sanitizeOptionalString(args.authorName),
      setting: {
        primary: sanitizeString(args.setting.primary),
        timeOfDay: sanitizeOptionalString(args.setting.timeOfDay),
        season: sanitizeOptionalString(args.setting.season),
        additionalNotes: sanitizeOptionalString(args.setting.additionalNotes),
      },
    };

    const now = Date.now();

    return await ctx.db.insert("books", {
      ...sanitizedArgs,
      userId: user._id,
      status: "setup",
      generationCreditsUsed: 0,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateBook = mutation({
  args: {
    bookId: v.id("books"),
    title: v.optional(v.string()),
    theme: v.optional(v.string()),
    authorName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    await verifyBookOwnership(ctx, args.bookId, user);

    const { bookId, ...updates } = args;
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined),
    );

    await ctx.db.patch(bookId, {
      ...filteredUpdates,
      updatedAt: Date.now(),
    });
  },
});

export const updateBookStatus = mutation({
  args: {
    bookId: v.id("books"),
    status: v.union(
      v.literal("setup"),
      v.literal("generating"),
      v.literal("draft"),
      v.literal("finalized"),
      v.literal("ordered"),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    await verifyBookOwnership(ctx, args.bookId, user);

    const updates: Record<string, unknown> = {
      status: args.status,
      updatedAt: Date.now(),
    };

    if (args.status === "finalized") {
      updates.finalizedAt = Date.now();
    }

    await ctx.db.patch(args.bookId, updates);
  },
});

export const updateCoverPrompt = mutation({
  args: {
    bookId: v.id("books"),
    coverPrompt: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    await verifyBookOwnership(ctx, args.bookId, user);

    await ctx.db.patch(args.bookId, {
      coverPrompt: args.coverPrompt,
      updatedAt: Date.now(),
    });
  },
});

export const deleteBook = mutation({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    await verifyBookOwnership(ctx, args.bookId, user);

    // Delete associated pages
    const pages = await ctx.db
      .query("pages")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .collect();

    for (const page of pages) {
      await ctx.db.delete(page._id);
    }

    // Delete associated characters
    const characters = await ctx.db
      .query("characters")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .collect();

    for (const character of characters) {
      await ctx.db.delete(character._id);
    }

    // Delete the book
    const draft = await ctx.db
      .query("plannerDrafts")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .unique();
    if (draft && draft.userId === user._id) await deleteDraft(ctx, draft);
    // Duplicates can still reference the book’s artwork.
    for (const item of await ctx.db
      .query("creations")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .collect())
      await ctx.db.delete(item._id);
    await ctx.db.delete(args.bookId);
  },
});

export const duplicateBook = mutation({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    const book = await verifyBookOwnership(ctx, args.bookId, user);

    const now = Date.now();

    // Create a copy of the book
    const newBookId = await ctx.db.insert("books", {
      userId: user._id,
      title: `${book.title} (Copy)`,
      theme: book.theme,
      themeCategory: book.themeCategory,
      artStyle: book.artStyle,
      setting: book.setting,
      mood: book.mood,
      preferences: book.preferences,
      detailImageIds: book.detailImageIds,
      awaitingApproval: book.awaitingApproval,
      authorName: book.authorName,
      coverPrompt: book.coverPrompt,
      coverImageId: book.coverImageId,
      pairedSpreads: book.pairedSpreads,
      pictureAndText: book.pictureAndText,
      previewCoverId: book.previewCoverId,
      coverByline: book.coverByline,
      coverSize: book.coverSize,
      status: "draft",
      generationCreditsUsed: 0,
      createdAt: now,
      updatedAt: now,
    });

    // Copy characters
    const characters = await ctx.db
      .query("characters")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .collect();

    for (const character of characters) {
      await ctx.db.insert("characters", {
        bookId: newBookId,
        name: character.name,
        role: character.role,
        description: character.description,
        illustrationNotes: character.illustrationNotes,
        relationship: character.relationship,
        referenceImageId: character.referenceImageId,
        additionalReferenceImageIds: character.additionalReferenceImageIds,
        aiStylePrompt: character.aiStylePrompt,
        order: character.order,
        createdAt: now,
      });
    }

    // Copy pages
    const pages = await ctx.db
      .query("pages")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .collect();

    for (const page of pages) {
      await ctx.db.insert("pages", {
        bookId: newBookId,
        pageNumber: page.pageNumber,
        pageType: page.pageType,
        textContent: page.textContent,
        textPosition: page.textPosition,
        imagePrompt: page.imagePrompt,
        imageId: page.imageId,
        imageSize: page.imageSize,
        layers: page.layers,
        fontSize: page.fontSize,
        imageGenerationCount: 0,
        createdAt: now,
        updatedAt: now,
      });
    }

    return newBookId;
  },
});

// Combined mutation to create a book with all its characters
export const createBookWithCharacters = mutation({
  args: {
    title: v.string(),
    theme: v.string(),
    themeCategory: v.optional(
      v.union(
        v.literal("adventure"),
        v.literal("friendship"),
        v.literal("family"),
        v.literal("learning"),
        v.literal("bedtime"),
        v.literal("custom"),
      ),
    ),
    artStyle,
    preferences: v.optional(storyPreferences),
    draftKey: v.optional(v.string()),
    previewCover: v.optional(v.object({ id: v.id("_storage"), digest: v.bytes() })),
    detailImageIds: v.optional(v.array(v.id("_storage"))),
    setting: v.object({
      primary: v.string(),
      timeOfDay: v.optional(v.string()),
      season: v.optional(v.string()),
      additionalNotes: v.optional(v.string()),
    }),
    mood,
    authorName: v.optional(v.string()),
    characters: v.array(
      v.object({
        name: v.string(),
        role: v.union(v.literal("main"), v.literal("supporting")),
        description: v.string(),
        illustrationNotes: v.optional(v.string()),
        relationship: v.optional(v.string()),
        referenceImageId: v.optional(v.id("_storage")),
        additionalReferenceImageIds: v.optional(v.array(v.id("_storage"))),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    const { characters, previewCover, draftKey, ...bookData } = args;
    const draft =
      draftKey &&
      (await ctx.db
        .query("plannerDrafts")
        .withIndex("by_owner_key", (q) => q.eq("userId", user._id).eq("key", draftKey))
        .unique());
    if (draftKey && (!draft || draft.bookId)) throw new Error("Reopen this book from My books.");
    validateBookInput(bookData);
    if (bookData.preferences) checkPreferences(bookData.preferences);
    validateCharactersArray(characters);
    if (!characters.length) throw new Error("Choose a main character.");
    const detailIds = bookData.detailImageIds ?? [];
    if (
      detailIds.length > detailPhotoLimit ||
      detailIds.length !== (bookData.preferences?.visualDetails?.length ?? 0)
    )
      throw new Error("Each story photo needs a label.");
    const ids = [...detailIds];
    for (const character of characters) {
      validateCharacterInput(character);
      const other = character.additionalReferenceImageIds ?? [];
      if (other.length >= characterPhotoLimit || (other.length && !character.referenceImageId))
        throw new Error("Choose a main photo and up to four more views.");
      if (character.referenceImageId) ids.push(character.referenceImageId, ...other);
    }
    if (ids.length > bookPhotoLimit) throw new Error("Choose up to 14 reference photos.");
    for (const id of ids) {
      const file = await ctx.db.system.get(id);
      if (!file || photoError({ size: file.size, type: file.contentType ?? "" }))
        throw new Error("Choose a JPEG, PNG or WebP up to 2 MB.");
    }
    if (previewCover) {
      // Verify the client has the JPEG before exposing its URL through the book.
      const file = await ctx.db.system.get(previewCover.id);
      const digest = new Uint8Array(previewCover.digest);
      if (
        digest.length !== 32 ||
        !bookData.preferences ||
        ids.includes(previewCover.id) ||
        !file ||
        file.contentType !== "image/jpeg" ||
        !file.size ||
        file.size > 2 * 1024 * 1024 ||
        (file.sha256 !== btoa(String.fromCharCode(...digest)) &&
          file.sha256 !== Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join(""))
      )
        throw new Error("Please save the generated cover again.");
    }
    const now = Date.now();

    // Create the book
    const bookId = await ctx.db.insert("books", {
      ...bookData,
      previewCoverId: previewCover?.id,
      coverByline: bookData.authorName?.trim()
        ? "By " + bookData.authorName.trim()
        : "For " + characters[0].name.trim(),
      userId: user._id,
      status: "setup",
      generationCreditsUsed: 0,
      createdAt: now,
      updatedAt: now,
    });

    if (draft) await ctx.db.patch(draft._id, { bookId });
    // Create all characters
    const characterIds = [];
    for (let i = 0; i < characters.length; i++) {
      const character = characters[i];
      const characterId = await ctx.db.insert("characters", {
        bookId,
        name: character.name,
        role: character.role,
        description: character.description,
        illustrationNotes: character.illustrationNotes,
        relationship: character.relationship,
        referenceImageId: character.referenceImageId,
        additionalReferenceImageIds: character.additionalReferenceImageIds,
        order: i,
        createdAt: now,
      });
      characterIds.push(characterId);
    }

    return { bookId, characterIds };
  },
});
