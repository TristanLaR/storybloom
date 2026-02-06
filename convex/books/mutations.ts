import { mutation } from "../_generated/server";
import { v } from "convex/values";
import {
  getAuthenticatedUser,
  verifyBookOwnership,
} from "../lib/authHelpers";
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
        v.literal("custom")
      )
    ),
    artStyle: v.union(
      v.literal("watercolor"),
      v.literal("cartoon"),
      v.literal("classic"),
      v.literal("whimsical"),
      v.literal("pastel"),
      v.literal("bold")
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
      v.literal("educational")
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
      Object.entries(updates).filter(([, value]) => value !== undefined)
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
      v.literal("ordered")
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
      authorName: book.authorName,
      coverPrompt: book.coverPrompt,
      coverImageId: book.coverImageId,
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
        relationship: character.relationship,
        referenceImageId: character.referenceImageId,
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
        v.literal("custom")
      )
    ),
    artStyle: v.union(
      v.literal("watercolor"),
      v.literal("cartoon"),
      v.literal("classic"),
      v.literal("whimsical"),
      v.literal("pastel"),
      v.literal("bold")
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
      v.literal("educational")
    ),
    authorName: v.optional(v.string()),
    characters: v.array(
      v.object({
        name: v.string(),
        role: v.union(v.literal("main"), v.literal("supporting")),
        description: v.string(),
        relationship: v.optional(v.string()),
        referenceImageId: v.optional(v.id("_storage")),
      })
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    const { characters, ...bookData } = args;
    const now = Date.now();

    // Create the book
    const bookId = await ctx.db.insert("books", {
      ...bookData,
      userId: user._id,
      status: "setup",
      generationCreditsUsed: 0,
      createdAt: now,
      updatedAt: now,
    });

    // Create all characters
    const characterIds = [];
    for (let i = 0; i < characters.length; i++) {
      const character = characters[i];
      const characterId = await ctx.db.insert("characters", {
        bookId,
        name: character.name,
        role: character.role,
        description: character.description,
        relationship: character.relationship,
        referenceImageId: character.referenceImageId,
        order: i,
        createdAt: now,
      });
      characterIds.push(characterId);
    }

    return { bookId, characterIds };
  },
});
