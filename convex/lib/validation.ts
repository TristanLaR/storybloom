/**
 * Input validation utilities for Convex functions.
 * Provides consistent validation across all endpoints.
 */

import { ValidationError } from "./errors";
import { illustrationNotesLimit } from "./photoLimits";

/**
 * Validation limits for user inputs
 */
export const LIMITS = {
  // String lengths
  title: { min: 1, max: 100 },
  theme: { min: 1, max: 500 },
  description: { min: 1, max: 1000 },
  name: { min: 1, max: 100 },
  authorName: { min: 1, max: 100 },
  setting: { min: 1, max: 300 },
  imagePrompt: { min: 1, max: 2000 },
  textContent: { min: 0, max: 5000 },
  relationship: { min: 0, max: 200 },
  illustrationNotes: { min: 0, max: illustrationNotesLimit },

  // Array sizes
  maxCharactersPerBook: 10,
  maxPagesPerBook: 50,

  // Numeric limits
  maxQuantity: 100,
  minQuantity: 1,
} as const;

/**
 * Validate string length
 */
export function validateStringLength(
  value: string,
  field: keyof typeof LIMITS,
  fieldName?: string
): void {
  const limit = LIMITS[field];
  if (typeof limit !== "object" || !("min" in limit)) {
    return;
  }

  const name = fieldName || field;

  if (value.length < limit.min) {
    throw new ValidationError(`${name} must be at least ${limit.min} character(s)`);
  }
  if (value.length > limit.max) {
    throw new ValidationError(`${name} must be at most ${limit.max} characters`);
  }
}

/**
 * Validate optional string length (skips if undefined)
 */
export function validateOptionalStringLength(
  value: string | undefined,
  field: keyof typeof LIMITS,
  fieldName?: string
): void {
  if (value !== undefined) {
    validateStringLength(value, field, fieldName);
  }
}

/**
 * Validate array length
 */
export function validateArrayLength<T>(
  array: T[],
  maxLength: number,
  fieldName: string
): void {
  if (array.length > maxLength) {
    throw new ValidationError(`${fieldName} cannot exceed ${maxLength} items`);
  }
}

/**
 * Validate numeric range
 */
export function validateNumberRange(
  value: number,
  min: number,
  max: number,
  fieldName: string
): void {
  if (value < min || value > max) {
    throw new ValidationError(`${fieldName} must be between ${min} and ${max}`);
  }
}

/**
 * Validate quantity for orders
 */
export function validateQuantity(quantity: number): void {
  validateNumberRange(
    quantity,
    LIMITS.minQuantity,
    LIMITS.maxQuantity,
    "Quantity"
  );
}

/**
 * Validate book creation input
 */
export function validateBookInput(args: {
  title: string;
  theme: string;
  authorName?: string;
  setting?: { primary: string; timeOfDay?: string; season?: string; additionalNotes?: string };
}): void {
  validateStringLength(args.title, "title", "Title");
  validateStringLength(args.theme, "theme", "Theme");
  validateOptionalStringLength(args.authorName, "authorName", "Author name");

  if (args.setting) {
    validateStringLength(args.setting.primary, "setting", "Setting");
    validateOptionalStringLength(args.setting.timeOfDay, "setting", "Time of day");
    validateOptionalStringLength(args.setting.season, "setting", "Season");
    validateOptionalStringLength(args.setting.additionalNotes, "description", "Additional notes");
  }
}

/**
 * Validate character input
 */
export function validateCharacterInput(args: {
  name: string;
  description: string;
  illustrationNotes?: string;
  relationship?: string;
}): void {
  validateStringLength(args.name, "name", "Character name");
  validateStringLength(args.description, "description", "Character description");
  validateOptionalStringLength(args.illustrationNotes, "illustrationNotes", "Illustration details");
  validateOptionalStringLength(args.relationship, "relationship", "Relationship");
}

/**
 * Validate characters array
 */
export function validateCharactersArray(characters: unknown[]): void {
  validateArrayLength(characters, LIMITS.maxCharactersPerBook, "Characters");
}

/**
 * Sanitize string input - trim whitespace and normalize
 */
export function sanitizeString(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/**
 * Sanitize optional string
 */
export function sanitizeOptionalString(value: string | undefined): string | undefined {
  return value ? sanitizeString(value) : undefined;
}
