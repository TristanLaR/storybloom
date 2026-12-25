import { queuePortrait } from "./portraits";
import { getRenderEntitlement } from "../lib/renderAccess";
import { detectPromptInjection, quickModerationCheck } from "../moderation/contentFilter";
import { action, internalMutation, mutation } from "../_generated/server";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { characterPhotoLimit, illustrationNotesLimit, photoError } from "../lib/photoLimits";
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

export const referenceUpload = mutation({
  args: {},
  handler: async (ctx) => {
    await getAuthenticatedUser(ctx);
    return ctx.storage.generateUploadUrl();
  },
});

// These are book-specific art directions. No portrait or preview is redrawn on save.
export const saveArtNotes = mutation({
  args: {
    bookId: v.id("books"),
    changes: v.array(v.object({ characterId: v.id("characters"), notes: v.string() })),
  },
  handler: async (ctx, { bookId, changes }) => {
    const book = await verifyBookOwnership(ctx, bookId, await getAuthenticatedUser(ctx));
    if (!book.awaitingApproval || !(await getRenderEntitlement(ctx, book)).size)
      throw new Error("This book is not waiting for review.");
    validateCharactersArray(changes);
    for (const { characterId, notes } of changes) {
      const character = await ctx.db.get(characterId);
      if (!character || character.bookId !== bookId) throw new Error("Check the book’s cast.");
      if (
        notes.length > illustrationNotesLimit ||
        !quickModerationCheck(notes).isClean ||
        detectPromptInjection(notes).detected
      )
        throw new Error("Check the illustration details.");
      await ctx.db.patch(characterId, { illustrationNotes: notes.trim() || undefined });
    }
    await ctx.db.patch(bookId, { updatedAt: Date.now() });
  },
});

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
      }),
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
      Object.entries(updates).filter(([, value]) => value !== undefined),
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

// Library photos belong to the template alone. Books get their own copies at checkout.
const detailFields = {
  name: v.string(),
  description: v.string(),
  appearance: v.string(),
  illustrationNotes: v.optional(v.string()),
  age: v.optional(v.string()),
  pronouns: v.optional(v.string()),
};

const templateFields = {
  ...detailFields,
  relationship: v.optional(v.string()),
  draftKey: v.optional(v.string()),
  paint: v.optional(v.boolean()),
};

function validateDetails(fields: {
  name: string;
  description: string;
  appearance: string;
  illustrationNotes?: string;
  age?: string;
  pronouns?: string;
}) {
  if (
    !fields.name.trim() ||
    fields.name.length > 40 ||
    fields.description.length > 500 ||
    fields.appearance.length > 400 ||
    (fields.illustrationNotes?.length ?? 0) > illustrationNotesLimit ||
    (fields.age && (!/^\d{1,3}$/.test(fields.age) || Number(fields.age) > 120)) ||
    (fields.pronouns && !["She / her", "He / him", "They / them"].includes(fields.pronouns))
  )
    throw new Error("Check your character details.");
  return {
    name: fields.name.trim(),
    description: fields.description.trim(),
    appearance: fields.appearance.trim(),
    illustrationNotes: fields.illustrationNotes?.trim() || undefined,
    age: fields.age,
    pronouns: fields.pronouns,
  };
}

// Edits accept no images, storage IDs, draft keys, or generation options.
export const editTemplateDetails = mutation({
  args: { templateId: v.id("characterTemplates"), ...detailFields },
  handler: async (ctx, { templateId, ...fields }) => {
    const user = await getAuthenticatedUser(ctx);
    const template = await ctx.db.get(templateId);
    if (template?.userId !== user._id) throw new Error("Character unavailable.");
    if (template.photoIds?.length && fields.appearance.length > 160)
      throw new Error("Shorten the photo notes.");
    await ctx.db.patch(templateId, { ...validateDetails(fields), updatedAt: Date.now() });
  },
});

export const requestPortrait = mutation({
  args: { templateId: v.id("characterTemplates"), restyle: v.optional(v.boolean()) },
  handler: async (ctx, { templateId, restyle }) => {
    const user = await getAuthenticatedUser(ctx);
    const template = await ctx.db.get(templateId);
    if (template?.userId !== user._id) throw new Error("Character unavailable.");
    await queuePortrait(ctx, template, restyle);
  },
});

export const saveTemplate = action({
  args: {
    ...templateFields,
    photos: v.array(v.object({ type: v.string(), bytes: v.bytes() })),
  },
  handler: async (ctx, { photos, ...fields }): Promise<Id<"characterTemplates">> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Sign in to save a character.");
    const details = validateDetails(fields);
    if (
      (fields.draftKey?.length ?? 0) > 80 ||
      (fields.relationship?.length ?? 0) > 70 ||
      photos.length > characterPhotoLimit ||
      (photos.length && fields.appearance.length > 160)
    )
      throw new Error("Check your character details.");

    const photoIds: Id<"_storage">[] = [];
    try {
      for (const { bytes, type } of photos) {
        const error = photoError({ type, size: bytes.byteLength });
        if (error) throw new Error(error);
        const header = String.fromCharCode(...new Uint8Array(bytes).slice(0, 12));
        if (
          !(type === "image/jpeg"
            ? header.startsWith("\xff\xd8\xff")
            : type === "image/png"
              ? header.startsWith("\x89PNG\r\n\x1a\n")
              : header.startsWith("RIFF") && header.slice(8) === "WEBP")
        ) {
          throw new Error("Invalid character photo.");
        }
        photoIds.push(await ctx.storage.store(new Blob([bytes], { type })));
      }
      return await ctx.runMutation(internal.characters.mutations.storeTemplate, {
        ...details,
        relationship: fields.relationship?.trim() || undefined,
        draftKey: fields.draftKey,
        paint: fields.paint,
        photoIds,
        userId,
      });
    } catch (error) {
      await Promise.all(photoIds.map((id) => ctx.storage.delete(id)));
      throw error;
    }
  },
});

export const storeTemplate = internalMutation({
  args: { ...templateFields, userId: v.id("users"), photoIds: v.array(v.id("_storage")) },
  handler: async (ctx, { paint, ...fields }) => {
    const { userId, draftKey } = fields;
    if (!(await ctx.db.get(userId))) throw new Error("Account unavailable");
    const now = Date.now();
    // A draft can resume in another tab, or retry a partially completed save.
    if (draftKey) {
      const saved = await ctx.db
        .query("characterTemplates")
        .withIndex("by_user_draft", (q) => q.eq("userId", userId).eq("draftKey", draftKey))
        .first();
      if (saved) {
        for (const id of fields.photoIds) await ctx.storage.delete(id);
        return saved._id;
      }
    }
    const id = await ctx.db.insert("characterTemplates", {
      ...fields,
      createdAt: now,
      updatedAt: now,
    });
    if (paint) {
      const template = await ctx.db.get(id);
      if (template) await queuePortrait(ctx, template);
    }
    return id;
  },
});

export const dismissGuide = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    await ctx.db.patch(user._id, { seenCharacterGuide: true });
  },
});

export const deleteCharacterTemplate = mutation({
  args: { templateId: v.id("characterTemplates") },
  handler: async (ctx, { templateId }) => {
    const user = await getAuthenticatedUser(ctx);
    const template = await ctx.db.get(templateId);
    if (template?.userId !== user._id) throw new Error("Character unavailable");
    for (const id of template.photoIds ?? []) await ctx.storage.delete(id);
    const portraits = new Set(template.portraitId ? [template.portraitId] : []);
    const history = await ctx.db
      .query("creations")
      .withIndex("by_template", (q) => q.eq("templateId", templateId))
      .collect();
    for (const item of history) {
      for (const image of item.images) portraits.add(image);
      await ctx.db.delete(item._id);
    }
    for (const id of portraits) await ctx.storage.delete(id);
    await ctx.db.delete(templateId);
  },
});
