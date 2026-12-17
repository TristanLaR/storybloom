import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";
import {
  type Person,
  type Plan,
  photosFor,
  appearanceOf,
  photoError,
} from "../wizard/planner/plan";

export type SavedCharacter = FunctionReturnType<
  typeof api.characters.queries.getUserCharacterTemplates
>[number];

export async function characterInput(person: Person) {
  return {
    name: person.name.trim(),
    description: person.description.trim(),
    appearance: appearanceOf(person),
    illustrationNotes: person.illustrationNotes?.trim() || undefined,
    relationship: person.relationship.trim() || undefined,
    photos: await Promise.all(
      photosFor(person).map(async (file) => ({
        type: file.type,
        bytes: await file.arrayBuffer(),
      })),
    ),
  };
}

// Use the same File path as the photo picker, including for cover generation and checkout.
export async function loadCharacter(entry: SavedCharacter): Promise<Person> {
  const files = await Promise.all(
    entry.photoUrls.map(async (url) => {
      if (!url) throw new Error("Photo unavailable");
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error("Photo unavailable");
      const blob = await response.blob();
      if (photoError(blob)) throw new Error("Invalid photo");
      return new File([blob], "character", { type: blob.type });
    }),
  );
  return {
    templateId: entry._id,
    role: "supporting",
    name: entry.name,
    description: entry.description,
    relationship: entry.relationship ?? "",
    age: entry.age,
    pronouns: entry.pronouns,
    appearance: files.length ? "" : (entry.appearance ?? ""),
    illustrationNotes: entry.illustrationNotes,
    photoNotes: files.length ? entry.appearance : undefined,
    photo: files[0],
    additionalPhotos: files.slice(1),
    restorePhotos: files.length > 0,
  };
}

export function openSlot(cast: Person[], name: string) {
  const available = (p: Person) =>
    !p.templateId &&
    !p.photo &&
    !p.description.trim() &&
    !p.appearance.trim() &&
    !p.illustrationNotes?.trim();
  const match = cast.findIndex(
    (p) => available(p) && p.name.trim().toLowerCase() === name.trim().toLowerCase(),
  );
  if (match >= 0) return match;
  const empty = cast.findIndex((p) => available(p) && !p.name.trim());
  return empty >= 0 ? empty : cast.length < 4 ? cast.length : -1;
}

export function addSaved(plan: Plan, entry: SavedCharacter, person: Person): Partial<Plan> {
  const i = openSlot(plan.cast, entry.name);
  if (i < 0 || plan.cast.some((p) => p.templateId === entry._id)) return {};
  const cast = [...plan.cast];
  cast[i] = {
    ...person,
    role: cast[i]?.role ?? "supporting",
    relationship: cast[i]?.relationship || person.relationship,
  };
  if (i !== 0) return { cast };
  return {
    cast,
    age: plan.age || entry.age || "",
    pronouns: plan.pronouns || entry.pronouns || "",
  };
}

export type SaveCharacter = (
  value: Awaited<ReturnType<typeof characterInput>> & {
    draftKey: string;
    paint?: boolean;
    age?: string;
    pronouns?: string;
  },
) => Promise<string>;

export function queueCharacters(plan: Plan): Plan {
  const pending =
    plan.keepCharacters !== false && plan.cast.some((p) => !p.templateId && p.name.trim());
  if (!pending) return { ...plan, pendingCharacters: false };
  return {
    ...plan,
    pendingCharacters: true,
    cast: plan.cast.map((p) =>
      p.templateId || p.draftKey || !p.name.trim() ? p : { ...p, draftKey: crypto.randomUUID() },
    ),
  };
}

export async function collectCharacters(
  plan: Plan,
  save: SaveCharacter,
  paint = false,
): Promise<Plan> {
  if (!plan.pendingCharacters) return plan;
  if (plan.keepCharacters === false) return { ...plan, pendingCharacters: false };
  const cast = await Promise.all(
    plan.cast.map(async (p, index) => {
      if (p.templateId || !p.draftKey || !p.name.trim()) return p;
      const templateId = await save({
        ...(await characterInput(p)),
        draftKey: p.draftKey,
        paint,
        ...(index === 0 && { age: plan.age, pronouns: plan.pronouns }),
      });
      return { ...p, templateId, restorePhotos: !!p.photo };
    }),
  );
  return { ...plan, cast, pendingCharacters: false };
}

// Only restore references that are still in the signed-in user's collection.
// Keep the book's own role, name, relationship and description intact.
export async function restoreCharacterPhotos(cast: Person[], entries: SavedCharacter[]) {
  return Promise.all(
    cast.map(async (person) => {
      if (!person.restorePhotos || person.photo) return person;
      const match = entries.find((entry) => entry._id === person.templateId);
      if (!match) return { ...person, restorePhotos: false };
      const { photo, additionalPhotos, photoNotes } = await loadCharacter(match);
      return { ...person, photo, additionalPhotos, photoNotes, restorePhotos: !!photo };
    }),
  );
}
