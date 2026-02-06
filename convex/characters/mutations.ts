import { mutation } from "../_generated/server";
import { v } from "convex/values";
import {
  getAuthenticatedUser,
  verifyBookOwnership,
  verifyCharacterOwnership,
} from "../lib/authHelpers";
import {
  validateCharacterInput,
  validateCharactersArray,
  sanitizeString,
  sanitizeOptionalString,
} from "../lib/validation";

export const createCharacter = mutation({
  args: {
    bookId: v.id("books"),
    name: v.string(),
    role: v.union(v.literal("main"), v.literal("supporting")),
    description: v.string(),
    relationship: v.optional(v.string()),
    referenceImageId: v.optional(v.id("_storage")),
    order: v.number(),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    await verifyBookOwnership(ctx, args.bookId, user);

    // Validate inputs
    validateCharacterInput({
      name: args.name,
      description: args.description,
      relationship: args.relationship,
    });

    return await ctx.db.insert("characters", {
      bookId: args.bookId,
      name: sanitizeString(args.name),
      role: args.role,
      description: sanitizeString(args.description),
      relationship: sanitizeOptionalString(args.relationship),
      referenceImageId: args.referenceImageId,
      order: args.order,
      createdAt: Date.now(),
    });
  },
});

export const createCharactersBulk = mutation({
  args: {
    bookId: v.id("books"),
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
    await verifyBookOwnership(ctx, args.bookId, user);

    // Validate array size
    validateCharactersArray(args.characters);

    // Validate each character
    for (const character of args.characters) {
      validateCharacterInput({
        name: character.name,
        description: character.description,
        relationship: character.relationship,
      });
    }

    const characterIds = [];
    const now = Date.now();

    for (let i = 0; i < args.characters.length; i++) {
      const character = args.characters[i];
      const id = await ctx.db.insert("characters", {
        bookId: args.bookId,
        name: sanitizeString(character.name),
        role: character.role,
        description: sanitizeString(character.description),
        relationship: sanitizeOptionalString(character.relationship),
        referenceImageId: character.referenceImageId,
        order: i,
        createdAt: now,
      });
      characterIds.push(id);
    }

    return characterIds;
  },
});

export const updateCharacter = mutation({
  args: {
    characterId: v.id("characters"),
    name: v.optional(v.string()),
    role: v.optional(v.union(v.literal("main"), v.literal("supporting"))),
    description: v.optional(v.string()),
    relationship: v.optional(v.string()),
    referenceImageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    await verifyCharacterOwnership(ctx, args.characterId, user);

    const { characterId, ...updates } = args;
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined)
    );

    await ctx.db.patch(characterId, filteredUpdates);
  },
});

export const deleteCharacter = mutation({
  args: { characterId: v.id("characters") },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    await verifyCharacterOwnership(ctx, args.characterId, user);

    await ctx.db.delete(args.characterId);
  },
});

// Character Template Mutations
export const createCharacterTemplate = mutation({
  args: {
    name: v.string(),
    role: v.union(v.literal("main"), v.literal("supporting")),
    description: v.string(),
    referenceImageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);

    return await ctx.db.insert("characterTemplates", {
      userId: user._id,
      name: args.name,
      role: args.role,
      description: args.description,
      referenceImageId: args.referenceImageId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});

export const updateCharacterTemplate = mutation({
  args: {
    templateId: v.id("characterTemplates"),
    name: v.optional(v.string()),
    role: v.optional(v.union(v.literal("main"), v.literal("supporting"))),
    description: v.optional(v.string()),
    referenceImageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    const template = await ctx.db.get(args.templateId);

    if (!template || template.userId !== user._id) {
      throw new Error("Unauthorized: You don't have permission to update this character template");
    }

    const { templateId, ...updates } = args;
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined)
    );

    await ctx.db.patch(args.templateId, {
      ...filteredUpdates,
      updatedAt: Date.now(),
    });
  },
});

export const deleteCharacterTemplate = mutation({
  args: { templateId: v.id("characterTemplates") },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    const template = await ctx.db.get(args.templateId);

    if (!template || template.userId !== user._id) {
      throw new Error("Unauthorized: You don't have permission to delete this character template");
    }

    await ctx.db.delete(args.templateId);
  },
});
