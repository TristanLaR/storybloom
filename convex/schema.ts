import { artStyle, mood, storyPreferences, storyDraft, artIssues } from "./lib/storyPreferences";
import { authTables } from "@convex-dev/auth/server";
import { printProof } from "./lulu/proof";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Auth tables from @convex-dev/auth
  ...authTables,

  // Users table (extended from auth)
  users: defineTable({
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    emailVerificationTime: v.optional(v.number()),
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    seenCharacterGuide: v.optional(v.boolean()),
    portraitRequests: v.optional(v.array(v.number())),
    stripeCustomerId: v.optional(v.string()),
    createdAt: v.optional(v.number()),
  })
    .index("email", ["email"])
    .index("phone", ["phone"])
    .index("by_stripe", ["stripeCustomerId"]),

  // A planner draft exists before checkout. Keys are local to each account.
  plannerDrafts: defineTable({
    userId: v.id("users"),
    key: v.string(),
    title: v.string(),
    data: v.string(),
    version: v.number(),
    pendingStory: v.optional(v.object({ comparison: v.boolean(), draft: storyDraft })),
    coverId: v.optional(v.id("_storage")),
    bookId: v.optional(v.id("books")),
    updatedAt: v.number(),
  })
    .index("by_owner_key", ["userId", "key"])
    .index("by_owner_updated", ["userId", "updatedAt"])
    .index("by_book", ["bookId"]),

  creations: defineTable({
    userId: v.id("users"),
    draftKey: v.optional(v.string()),
    bookId: v.optional(v.id("books")),
    templateId: v.optional(v.id("characterTemplates")),
    kind: v.union(
      v.literal("title"),
      v.literal("story"),
      v.literal("cover"),
      v.literal("portrait"),
      v.literal("illustration"),
      v.literal("artReview"),
    ),
    title: v.string(),
    input: v.optional(v.string()),
    output: v.optional(v.string()),
    text: v.optional(v.string()),
    images: v.array(v.id("_storage")),
  })
    .index("by_owner", ["userId"])
    .index("by_owner_draft", ["userId", "draftKey"])
    .index("by_book", ["bookId"])
    .index("by_template", ["templateId"]),

  // Books table
  books: defineTable({
    userId: v.id("users"),
    title: v.string(),
    status: v.union(
      v.literal("setup"),
      v.literal("generating"),
      v.literal("draft"),
      v.literal("finalized"),
      v.literal("ordered"),
    ),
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
    pendingStory: v.optional(storyDraft),
    artReview: v.optional(
      v.object({
        jobId: v.id("generationJobs"),
        status: v.union(
          v.literal("queued"),
          v.literal("checking"),
          v.literal("unavailable"),
          v.literal("checked"),
        ),
        issues: artIssues,
      }),
    ),
    detailImageIds: v.optional(v.array(v.id("_storage"))),
    awaitingApproval: v.optional(v.boolean()),
    setting: v.object({
      primary: v.string(),
      timeOfDay: v.optional(v.string()),
      season: v.optional(v.string()),
      additionalNotes: v.optional(v.string()),
    }),
    mood,
    authorName: v.optional(v.string()),
    pairedSpreads: v.optional(v.boolean()),
    pictureAndText: v.optional(v.boolean()),
    previewCoverId: v.optional(v.id("_storage")),
    coverByline: v.optional(v.string()),
    coverSize: v.optional(v.union(v.literal("1K"), v.literal("high"), v.literal("4K"))),
    coverImageId: v.optional(v.id("_storage")),
    coverPrompt: v.optional(v.string()),
    coverRegenerationCount: v.optional(v.number()),
    interiorPdfId: v.optional(v.id("_storage")),
    coverPdfId: v.optional(v.id("_storage")),
    printProof: v.optional(printProof),
    generationCreditsUsed: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    finalizedAt: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_user_status", ["userId", "status"])
    .index("by_status", ["status"]),

  // Character templates (user's reusable characters)
  characterTemplates: defineTable({
    userId: v.id("users"),
    name: v.string(),
    // Legacy records may have a role. New books choose it independently.
    role: v.optional(v.union(v.literal("main"), v.literal("supporting"))),
    referenceImageId: v.optional(v.id("_storage")),
    photoIds: v.optional(v.array(v.id("_storage"))),
    portraitId: v.optional(v.id("_storage")),
    portraitStyle: v.optional(v.union(v.literal("storybook"), v.literal("storybook-solo"))),
    portraitAttempt: v.optional(v.number()),
    portraitStatus: v.optional(
      v.union(
        v.literal("queued"),
        v.literal("drawing"),
        v.literal("failed"),
        v.literal("unavailable"),
        v.literal("limited"),
      ),
    ),
    appearance: v.optional(v.string()),
    illustrationNotes: v.optional(v.string()),
    relationship: v.optional(v.string()),
    age: v.optional(v.string()),
    pronouns: v.optional(v.string()),
    draftKey: v.optional(v.string()),
    description: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_created", ["userId", "createdAt"])
    .index("by_user_draft", ["userId", "draftKey"]),

  // Characters table (instances in books)
  characters: defineTable({
    bookId: v.id("books"),
    name: v.string(),
    role: v.union(v.literal("main"), v.literal("supporting")),
    referenceImageId: v.optional(v.id("_storage")),
    additionalReferenceImageIds: v.optional(v.array(v.id("_storage"))),
    illustrationNotes: v.optional(v.string()),
    description: v.string(),
    relationship: v.optional(v.string()),
    aiStylePrompt: v.optional(v.string()),
    order: v.number(),
    createdAt: v.number(),
  })
    .index("by_book", ["bookId"])
    .index("by_book_order", ["bookId", "order"]),

  // Pages table
  pages: defineTable({
    bookId: v.id("books"),
    pageNumber: v.number(),
    pageType: v.union(
      v.literal("title"),
      v.literal("story"),
      v.literal("back_cover"),
      v.literal("dedication"),
    ),
    textContent: v.string(),
    textPosition: v.union(v.literal("top"), v.literal("middle"), v.literal("bottom")),
    imageId: v.optional(v.id("_storage")),
    imagePrompt: v.string(),
    plannedText: v.optional(v.string()),
    visualState: v.optional(v.string()),
    imageSize: v.optional(v.union(v.literal("1K"), v.literal("high"), v.literal("4K"))),
    fontSize: v.optional(v.number()),
    layers: v.optional(
      v.array(
        v.object({
          imageId: v.id("_storage"),
          label: v.string(),
          x: v.number(),
          y: v.number(),
          scale: v.number(),
        }),
      ),
    ),
    imageGenerationCount: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_book", ["bookId"])
    .index("by_book_page", ["bookId", "pageNumber"]),

  // Orders table
  orders: defineTable({
    bookId: v.id("books"),
    userId: v.id("users"),
    luluOrderId: v.optional(v.string()),
    luluPrintJobId: v.optional(v.string()),
    luluSandbox: v.optional(v.boolean()),
    luluSubmitting: v.optional(v.boolean()),
    quantity: v.number(),
    status: v.union(
      v.literal("pending_payment"),
      v.literal("paid"),
      v.literal("submitted_to_lulu"),
      v.literal("printing"),
      v.literal("shipped"),
      v.literal("delivered"),
      v.literal("cancelled"),
    ),
    shippingAddress: v.object({
      name: v.string(),
      street1: v.string(),
      street2: v.optional(v.string()),
      city: v.string(),
      state: v.string(),
      postalCode: v.string(),
      country: v.string(),
      phone: v.optional(v.string()),
    }),
    shippingMethod: v.string(),
    printCost: v.number(),
    shippingCost: v.number(),
    taxAmount: v.number(),
    totalAmount: v.number(),
    stripePaymentIntentId: v.optional(v.string()),
    trackingNumber: v.optional(v.string()),
    trackingUrl: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_book", ["bookId"])
    .index("by_status", ["status"])
    .index("by_lulu_order", ["luluOrderId"]),

  // Payments table (for generation fees)
  payments: defineTable({
    userId: v.id("users"),
    bookId: v.optional(v.id("books")),
    orderId: v.optional(v.id("orders")),
    type: v.union(v.literal("generation"), v.literal("print_order"), v.literal("regeneration")),
    amount: v.number(),
    live: v.optional(v.boolean()),
    stripePaymentIntentId: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("succeeded"),
      v.literal("failed"),
      v.literal("refunded"),
    ),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_book", ["bookId"])
    .index("by_stripe", ["stripePaymentIntentId"]),

  // Generation jobs table (for tracking AI generation progress)
  generationJobs: defineTable({
    bookId: v.id("books"),
    type: v.union(
      v.literal("story"),
      v.literal("images"),
      v.literal("cover"),
      v.literal("single_image"),
    ),
    status: v.union(
      v.literal("pending"),
      v.literal("in_progress"),
      v.literal("completed"),
      v.literal("failed"),
    ),
    size: v.optional(v.union(v.literal("1K"), v.literal("high"), v.literal("4K"))),
    progress: v.number(),
    currentStep: v.optional(v.string()),
    error: v.optional(v.string()),
    pageId: v.optional(v.id("pages")),
    createdAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_book", ["bookId"])
    .index("by_status", ["status"]),

  // Content moderation flags table
  moderationFlags: defineTable({
    bookId: v.optional(v.id("books")),
    userId: v.id("users"),
    contentType: v.union(
      v.literal("book_setup"),
      v.literal("character"),
      v.literal("story_text"),
      v.literal("image_prompt"),
      v.literal("generated_content"),
    ),
    flaggedContent: v.string(),
    flaggedItems: v.array(v.string()),
    severity: v.union(v.literal("low"), v.literal("medium"), v.literal("high")),
    status: v.union(
      v.literal("pending_review"),
      v.literal("approved"),
      v.literal("rejected"),
      v.literal("auto_blocked"),
    ),
    reviewedBy: v.optional(v.string()),
    reviewedAt: v.optional(v.number()),
    reviewNotes: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_book", ["bookId"])
    .index("by_user", ["userId"])
    .index("by_status", ["status"])
    .index("by_severity", ["severity"]),
});
