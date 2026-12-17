"use client";

import { useState } from "react";
import { StoryProgress } from "./story-progress";
import { useRouter } from "next/navigation";
import { useConvexAuth, useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import type { Doc, Id } from "../../../../convex/_generated/dataModel";
import { PRICING, usd } from "../../../../convex/lib/pricing";
import { type Plan, custom, photosFor, draftKey } from "./plan";
import { forgetDraftCover, rememberCover, sampleArt } from "./checkout-cover";
import { storyInput } from "./story-input";
import s from "./planner.module.css";

function PrepareBook({ plan, cover }: { plan: Plan; cover: string }) {
  const router = useRouter();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const upload = useMutation(api.characters.mutations.referenceUpload);
  const create = useMutation(api.books.mutations.createBookWithCharacters);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (isLoading) return <p role="status">Checking your account…</p>;
  if (!isAuthenticated)
    return (
      <p>
        <a className={s.link} target="_blank" rel="noopener" href="/login">
          Sign in or create an account
        </a>{" "}
        in a new tab, then return here to check out.
      </p>
    );

  async function prepare() {
    if (!plan.agreed || busy) return;
    setBusy(true);
    setError("");
    try {
      const input = storyInput(plan);
      async function uploadPhoto(photo: Blob) {
        const response = await fetch(await upload({}), {
          method: "POST",
          headers: { "Content-Type": photo.type },
          body: photo,
        });
        if (!response.ok) throw new Error();
        const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
        return storageId;
      }
      const characters = await Promise.all(
        input.characters.map(async (character, i) => {
          const [referenceImageId, ...additionalReferenceImageIds] = await Promise.all(
            photosFor(plan.cast[i]).map(uploadPhoto),
          );
          return { ...character, referenceImageId, additionalReferenceImageIds };
        }),
      );
      const detailImageIds = await Promise.all(
        (plan.detailPhotos ?? []).map(({ file }) => uploadPhoto(file)),
      );
      // Save the exact artwork the family approved before leaving for payment.
      const jpeg = cover ? await (await fetch(cover)).blob() : null;
      const previewCover = jpeg
        ? {
            id: await uploadPhoto(jpeg),
            digest: await crypto.subtle.digest("SHA-256", await jpeg.arrayBuffer()),
          }
        : undefined;
      const { bookId } = await create({
        draftKey: plan.account?.key,
        previewCover,
        detailImageIds,
        ...input,
        characters,
        mood: (plan.moods[0] === custom ? "Custom" : input.mood) as Doc<"books">["mood"],
        artStyle: input.artStyle as Doc<"books">["artStyle"],
      });
      if (!cover)
        await rememberCover(
          bookId,
          sampleArt(plan)[plan.coverArt],
          plan.author.trim() ? "By " + plan.author.trim() : "For " + plan.cast[0].name.trim(),
        );
      // The saved book now has its own Continue link on the shelf.
      try {
        sessionStorage.removeItem(draftKey);
        forgetDraftCover(plan.draftCoverId);
      } catch {}
      router.push("/book/" + bookId + "/generating");
    } catch {
      setError("We couldn’t save your book. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={s.primary} disabled={busy} onClick={prepare}>
        {busy && <span className={s.spinner} />}{" "}
        {busy ? "Saving your book…" : "Continue to payment"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

export function Checkout({
  plan,
  testStory,
  cover,
  busy,
  reviewing,
  stopWriting,
  error,
}: {
  plan: Plan;
  cover: string;
  testStory?: () => void;
  busy: boolean;
  reviewing: boolean;
  stopWriting: () => void;
  error: string;
}) {
  if (busy)
    return (
      <div className={s.writingProgress}>
        <StoryProgress reviewing={reviewing} />
        <button type="button" className={s.link} onClick={stopWriting}>
          Stop waiting
        </button>
      </div>
    );
  return (
    <>
      <p>
        <strong>{usd(PRICING.generation)} USD</strong> for a 24-page digital book with{" "}
        {PRICING.includedRevisions} illustration revisions.
      </p>
      <ol className={s.nextSteps}>
        <li>After payment, we write your story and review it scene by scene.</li>
        <li>Edit the story and add an optional dedication on page 24.</li>
        <li>
          After you approve the words, we illustrate the 11 left-hand pages. Your words go on the
          right.
        </li>
        <li>
          {cover
            ? "We’ll keep the cover you just previewed."
            : "You chose sample art. We’ll create your own cover with the illustrations."}
        </li>
      </ol>
      {process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY && process.env.NEXT_PUBLIC_CONVEX_URL ? (
        <PrepareBook plan={plan} cover={cover} />
      ) : (
        <p>Checkout isn’t available yet. You can still preview your cover for free.</p>
      )}
      {testStory && (
        <div className={s.testStory}>
          <button type="button" className={s.surprise} onClick={testStory}>
            {plan.manuscript
              ? "Open test draft"
              : error
                ? "Try writing again"
                : "Test story locally"}
          </button>
          <p role="status">
            {plan.manuscript
              ? "Opens your saved draft without a new request."
              : "Local test only. Writing and review use two OpenAI text requests. No payment or images."}
          </p>
          <a className={s.link} href="/book/new/editor" target="_blank" rel="noopener">
            Try the editor with a sample story
          </a>
          {error && (
            <p role="alert" className={s.error}>
              {error}
            </p>
          )}
        </div>
      )}
    </>
  );
}
