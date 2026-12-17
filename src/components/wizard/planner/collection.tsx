"use client";
import { useState, useEffect } from "react";
import { CharacterCard } from "@/components/storybook/character-card";
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react";
import { useAuthToken } from "@convex-dev/auth/react";
import { api } from "../../../../convex/_generated/api";
import {
  collectCharacters,
  openSlot,
  type SavedCharacter,
  type SaveCharacter,
} from "@/components/storybook/characters";
import { draftKey, draftText, readDraft, type Plan } from "./plan";
import { Icon } from "./icons";
import s from "./planner.module.css";

export type PlannerAccount = {
  signedIn: boolean;
  loading: boolean;
  owner?: string;
  token: string | null;
  persist: ReturnType<typeof useMutation<typeof api.drafts.save>>;
  savePreview: ReturnType<typeof useAction<typeof api.drafts.savePreview>>;
  author?: string;
  characters?: SavedCharacter[];
  save: SaveCharacter;
};

export function usePlannerAccount(): PlannerAccount {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const token = useAuthToken();
  const persist = useMutation(api.drafts.save);
  const savePreview = useAction(api.drafts.savePreview);
  const user = useQuery(api.auth.currentUser, isAuthenticated ? {} : "skip");
  const characters = useQuery(
    api.characters.queries.getUserCharacterTemplates,
    isAuthenticated ? {} : "skip",
  );
  const save = useAction(api.characters.mutations.saveTemplate);
  return {
    signedIn: isAuthenticated,
    loading: isLoading || (isAuthenticated && user === undefined),
    owner: user?._id,
    token,
    persist,
    savePreview,
    author: user?.name,
    characters,
    save,
  };
}

export function ChooseCharacter({
  plan,
  account,
  choose,
  loading,
}: {
  plan: Plan;
  account: PlannerAccount;
  choose: (entry: SavedCharacter) => void;
  loading?: string;
}) {
  if (!account.signedIn) return null;
  if (!account.characters)
    return (
      <p className={s.note} role="status">
        Finding your characters…
      </p>
    );
  if (!account.characters.length) return null;
  return (
    <section className={s.collection} aria-labelledby="your-characters">
      <h2 id="your-characters">My characters</h2>
      <p>
        {plan.cast.length === 4 && plan.cast.every((p) => p.name.trim())
          ? "Your cast is full. Remove someone to make room."
          : !plan.cast[0].name.trim()
            ? "Pick a familiar face to be the hero, or create someone below."
            : "Choose someone to join the story. Changes here apply to this book only."}
      </p>
      <div className={s.portraits}>
        {account.characters.map((entry) => {
          const selected = plan.cast.some((p) => p.templateId === entry._id);
          const pending = loading === entry._id;
          return (
            <CharacterCard
              key={entry._id}
              heading="h3"
              character={entry}
              disabled={!!loading || selected || openSlot(plan.cast, entry.name) < 0}
              data-selected={selected}
              aria-busy={pending}
              onClick={() => choose(entry)}
              aria-label={entry.name + (selected ? " is in the story" : " — add to story")}
            >
              {(pending || selected) && (
                <span className={s.castMark} aria-hidden="true">
                  {pending ? <span className={s.spinner} /> : <Icon name="check" size={21} />}
                </span>
              )}
            </CharacterCard>
          );
        })}
      </div>
    </section>
  );
}

// A guest who signs up in the same tab arrives on the bookshelf before returning to the wizard.
export function PendingCharacters() {
  const save = useAction(api.characters.mutations.saveTemplate);
  const [status, setStatus] = useState("");
  useEffect(() => {
    let active = true;
    async function claim() {
      let raw;
      try {
        raw = sessionStorage.getItem(draftKey);
      } catch {
        return;
      }
      const draft = raw ? readDraft(raw) : undefined;
      if (
        !draft?.plan.agreed ||
        draft.plan.account ||
        !draft.plan.pendingCharacters ||
        draft.plan.keepCharacters === false
      )
        return;
      try {
        const updated = await collectCharacters(draft.plan, save);
        if (!active || sessionStorage.getItem(draftKey) !== raw) return;
        sessionStorage.setItem(draftKey, draftText(updated, draft.step));
        setStatus("Your story characters are now in My characters.");
      } catch {
        if (active)
          setStatus(
            "Your characters are still in your draft. Reopen the book to try saving again.",
          );
      }
    }
    void claim();
    return () => {
      active = false;
    };
  }, [save]);
  return status ? (
    <p role="status" className={s.note}>
      {status}
    </p>
  ) : null;
}
