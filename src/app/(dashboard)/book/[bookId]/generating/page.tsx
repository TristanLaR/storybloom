"use client";

import { use, useState, useMemo } from "react";
import Link from "next/link";
import { StoryProgress } from "@/components/wizard/planner/story-progress";
import { StoryEditor } from "@/components/wizard/planner/story-editor";
import { useMutation, useAction, useQuery } from "convex/react";
import { api } from "../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../convex/_generated/dataModel";
import { PRICING, usd } from "../../../../../../convex/lib/pricing";
import { BookWorkspace, CoverPreview } from "@/components/wizard/planner/book-workspace";
import { checkoutCover } from "@/components/wizard/planner/checkout-cover";
import p from "@/components/wizard/planner/planner.module.css";
import s from "@/components/wizard/planner/studio.module.css";
import { BookPayment } from "@/components/payment/BookPayment";

export default function GeneratingPage({ params }: { params: Promise<{ bookId: string }> }) {
  const bookId = use(params).bookId as Id<"books">;
  const preview = useMemo(() => checkoutCover(bookId), [bookId]);
  const state = useQuery(api.books.queries.illustrationStatus, { bookId });
  const save = useMutation(api.pages.mutations.saveManuscript);
  const saveNotes = useMutation(api.characters.mutations.saveArtNotes);
  const start = useAction(api.books.actions.generateBook);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    setLoading(true);
    setError("");
    try {
      await start({ bookId });
    } catch {
      setError("Couldn’t start the book. Check your generation setup and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!state)
    return (
      <BookWorkspace
        title={state === undefined ? "Opening your book…" : "This book isn’t available"}
      >
        <div className={s.opening} role="status">
          {state === undefined ? (
            <span className={p.spinner} />
          ) : (
            <Link href="/dashboard" className={p.link}>
              Back to My Books
            </Link>
          )}
        </div>
      </BookWorkspace>
    );
  if (state.manuscript)
    return (
      <StoryEditor
        key={bookId}
        title={state.title}
        cover={state.coverUrl ?? preview?.cover}
        byline={state.byline ?? preview?.byline}
        text={state.manuscript}
        pictures={state.pictures}
        choices={state.choices ?? undefined}
        saveNotes={async (notes) => {
          const changes = state.choices?.characters.flatMap((c, i) =>
            notes[i] === (c.illustrationNotes ?? "")
              ? []
              : [{ characterId: c._id, notes: notes[i] }],
          );
          if (changes?.length) await saveNotes({ bookId, changes });
        }}
        save={async (text, approve) => {
          await save({ bookId, text, approve });
        }}
      />
    );
  const { job, size } = state;
  const running = job?.status === "pending" || job?.status === "in_progress";
  const drawing = state.storyWritten || state.ready || !!job?.progress;
  const stage = !size ? "Checkout" : drawing ? "Illustrations" : "Story";
  const heading = !size
    ? "Your digital book"
    : state.ready
      ? "Your book is ready"
      : running
        ? drawing
          ? "Illustrating your book"
          : job?.currentStep
            ? "Reviewing your story"
            : "Writing your story"
        : job?.error
          ? "Let’s try that again"
          : drawing
            ? "Finish your illustrations"
            : "Let’s write your story";
  return (
    <BookWorkspace
      stage={stage}
      title={heading}
      description={
        !size
          ? "After payment, we’ll write and review your story. You can edit it before we illustrate."
          : undefined
      }
    >
      <div className={s.checkout}>
        <div className={s.product}>
          <CoverPreview
            title={state.title}
            byline={state.byline ?? preview?.byline}
            cover={state.coverUrl ?? preview?.cover}
          />
        </div>
        <section className={s.order}>
          <h2>{state.title}</h2>
          {!size ? (
            <>
              <p>
                A 24-page digital book with 11 illustrated scenes and {PRICING.includedRevisions}{" "}
                illustration revisions. Extra revisions cost {usd(PRICING.regeneration)} each.
              </p>
              {process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.startsWith("pk_test_") && (
                <p>Test checkout renders at 1K. OpenAI API charges still apply.</p>
              )}
              <BookPayment bookId={bookId} />
            </>
          ) : state.ready ? (
            <Link className={p.primary} href={"/book/" + bookId}>
              Open your book
            </Link>
          ) : running ? (
            <div>
              {drawing ? (
                <div role="status">
                  <p>{job.currentStep || "Preparing your illustrations…"}</p>
                  <progress
                    aria-label="Book progress"
                    value={job.progress || undefined}
                    max={100}
                  />
                </div>
              ) : (
                <StoryProgress reviewing={!!job.currentStep} />
              )}
              <p>It’s safe to leave. Find your book in My Books when you’re ready.</p>
            </div>
          ) : (
            <>
              {job?.error && <p role="alert">{job.error}</p>}
              {size === "1K" && <p>Test renders use 1K images. OpenAI API charges still apply.</p>}
              <button type="button" className={p.primary} disabled={loading} onClick={generate}>
                {loading
                  ? "Starting…"
                  : job?.error
                    ? "Resume"
                    : drawing
                      ? "Continue illustrating"
                      : "Write my story"}
              </button>
              {error && <p role="alert">{error}</p>}
            </>
          )}
        </section>
      </div>
    </BookWorkspace>
  );
}
