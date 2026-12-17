/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as ai_actions from "../ai/actions.js";
import type * as ai_illustrations from "../ai/illustrations.js";
import type * as ai_openai from "../ai/openai.js";
import type * as ai_story from "../ai/story.js";
import type * as auth from "../auth.js";
import type * as drafts from "../drafts.js";
import type * as books_actions from "../books/actions.js";
import type * as books_internalMutations from "../books/internalMutations.js";
import type * as books_internalQueries from "../books/internalQueries.js";
import type * as books_mutations from "../books/mutations.js";
import type * as books_queries from "../books/queries.js";
import type * as characters_internalMutations from "../characters/internalMutations.js";
import type * as characters_internalQueries from "../characters/internalQueries.js";
import type * as characters_mutations from "../characters/mutations.js";
import type * as characters_queries from "../characters/queries.js";
import type * as generationJobs_mutations from "../generationJobs/mutations.js";
import type * as generationJobs_queries from "../generationJobs/queries.js";
import type * as http from "../http.js";
import type * as lib_authHelpers from "../lib/authHelpers.js";
import type * as lib_config from "../lib/config.js";
import type * as lib_errors from "../lib/errors.js";
import type * as lib_placement from "../lib/placement.js";
import type * as lib_pricing from "../lib/pricing.js";
import type * as lib_rateLimit from "../lib/rateLimit.js";
import type * as lib_renderAccess from "../lib/renderAccess.js";
import type * as lib_renderQueue from "../lib/renderQueue.js";
import type * as lib_validation from "../lib/validation.js";
import type * as lulu_actions from "../lulu/actions.js";
import type * as lulu_client from "../lulu/client.js";
import type * as moderation_contentFilter from "../moderation/contentFilter.js";
import type * as moderation_mutations from "../moderation/mutations.js";
import type * as moderation_queries from "../moderation/queries.js";
import type * as orders_mutations from "../orders/mutations.js";
import type * as orders_queries from "../orders/queries.js";
import type * as pages_mutations from "../pages/mutations.js";
import type * as pages_queries from "../pages/queries.js";
import type * as payments_actions from "../payments/actions.js";
import type * as payments_mutations from "../payments/mutations.js";
import type * as pdf_actions from "../pdf/actions.js";
import type * as types from "../types.js";
import type * as users_mutations from "../users/mutations.js";
import type * as users_queries from "../users/queries.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "ai/actions": typeof ai_actions;
  "ai/illustrations": typeof ai_illustrations;
  "ai/openai": typeof ai_openai;
  "ai/story": typeof ai_story;
  auth: typeof auth;
  drafts: typeof drafts;
  "books/actions": typeof books_actions;
  "books/internalMutations": typeof books_internalMutations;
  "books/internalQueries": typeof books_internalQueries;
  "books/mutations": typeof books_mutations;
  "books/queries": typeof books_queries;
  "characters/internalMutations": typeof characters_internalMutations;
  "characters/internalQueries": typeof characters_internalQueries;
  "characters/mutations": typeof characters_mutations;
  "characters/queries": typeof characters_queries;
  "generationJobs/mutations": typeof generationJobs_mutations;
  "generationJobs/queries": typeof generationJobs_queries;
  http: typeof http;
  "lib/authHelpers": typeof lib_authHelpers;
  "lib/config": typeof lib_config;
  "lib/errors": typeof lib_errors;
  "lib/placement": typeof lib_placement;
  "lib/pricing": typeof lib_pricing;
  "lib/rateLimit": typeof lib_rateLimit;
  "lib/renderAccess": typeof lib_renderAccess;
  "lib/renderQueue": typeof lib_renderQueue;
  "lib/validation": typeof lib_validation;
  "lulu/actions": typeof lulu_actions;
  "lulu/client": typeof lulu_client;
  "moderation/contentFilter": typeof moderation_contentFilter;
  "moderation/mutations": typeof moderation_mutations;
  "moderation/queries": typeof moderation_queries;
  "orders/mutations": typeof orders_mutations;
  "orders/queries": typeof orders_queries;
  "pages/mutations": typeof pages_mutations;
  "pages/queries": typeof pages_queries;
  "payments/actions": typeof payments_actions;
  "payments/mutations": typeof payments_mutations;
  "pdf/actions": typeof pdf_actions;
  types: typeof types;
  "users/mutations": typeof users_mutations;
  "users/queries": typeof users_queries;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
