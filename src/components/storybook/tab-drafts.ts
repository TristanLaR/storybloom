import { draftKey, hasPlanContent, readDraft, sampleKey } from "../wizard/planner/plan";

export const otherDraftsKey = "storybloom:other-drafts:v1";

export function activeDraft(raw: string | null) {
  const draft = raw && readDraft(raw);
  return draft && hasPlanContent(draft.plan, draft.step) ? draft : undefined;
}

export function otherDrafts(raw: string | null) {
  if (!raw) return [];
  try {
    const entries: unknown = JSON.parse(raw);
    if (!Array.isArray(entries)) return [];
    return entries.flatMap((entry: unknown) => {
      if (typeof entry !== "string") return [];
      const draft = activeDraft(entry);
      return draft && !draft.plan.account ? [{ ...draft, raw: entry }] : [];
    });
  } catch {
    return [];
  }
}

// Only switch on a dashboard action. A visit, a refresh or browser Back must
// never start a new story. Keep the same photo-free drafts used by the planner.
export function switchDraft(storage: Storage, selected?: string) {
  const current = storage.getItem(draftKey);
  const others = otherDrafts(storage.getItem(otherDraftsKey)).map(({ raw }) => raw);
  if (selected && !others.includes(selected)) throw new Error("Draft unavailable");
  // Back up first. If the browser is out of space, the active draft stays intact.
  const active = activeDraft(current);
  if (current && active && !active.plan.account && !others.includes(current)) {
    others.unshift(current);
    storage.setItem(otherDraftsKey, JSON.stringify(others));
  }
  if (selected) {
    storage.setItem(draftKey, selected);
    storage.setItem(otherDraftsKey, JSON.stringify(others.filter((raw) => raw !== selected)));
  } else {
    storage.removeItem(draftKey);
    storage.removeItem(sampleKey);
  }
}
