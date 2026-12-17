"use client";

import { useSyncExternalStore } from "react";
import { draftKey } from "@/components/wizard/planner/plan";
import { activeDraft } from "./tab-drafts";

function subscribe(refresh: () => void) {
  window.addEventListener("pageshow", refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener("pageshow", refresh);
    window.removeEventListener("storage", refresh);
  };
}

export function useTabItem(key: string) {
  return useSyncExternalStore(
    subscribe,
    () => {
      try {
        return sessionStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null,
  );
}

export function DraftLabel({ children }: { children: string }) {
  const resume = activeDraft(useTabItem(draftKey));
  return resume ? "Resume draft" : children;
}
