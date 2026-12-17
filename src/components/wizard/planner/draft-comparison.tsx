import { useEffect, useRef, useState } from "react";
import { editorDraft } from "../../../../convex/lib/bookLayout";
import { type Plan, bookTitle } from "./plan";
import { requestPreview } from "./preview-request";
import { Icon } from "./icons";
import { spreads } from "./story-layout";
import { StoryProgress } from "./story-progress";
import p from "./planner.module.css";
import s from "./draft-comparison.module.css";

export function DraftComparison({
  plan,
  onReady,
  storageFailed,
  account,
}: {
  account?: Parameters<typeof requestPreview>[3];
  plan: Plan;
  onReady: (alternate: string[], pictures?: Plan["pictures"]) => void;
  storageFailed: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [phase, setPhase] = useState<"read" | "confirm" | "write" | "review">("read");
  const [error, setError] = useState("");
  const [view, setView] = useState<"both" | "earlier" | "new">("both");
  const [showIdeas, setShowIdeas] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const earlier = [plan.manuscript ?? [], ...(plan.previousComparisons ?? [])];
  const index = selected ?? earlier.length - 1;
  const original = editorDraft(earlier[index]);
  const other = plan.alternateManuscript && editorDraft(plan.alternateManuscript);
  const title = bookTitle(plan);
  const reading = !!other && phase === "read";
  const label = (i: number) => (i === 0 ? "Original" : "Draft " + (i + 1));

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("compare") === "1")
      dialog.current?.showModal();
    return () => request.current?.abort();
  }, []);

  async function write() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPhase("write");
    setError("");
    try {
      const result = await requestPreview(
        plan,
        "story",
        controller.signal,
        account && { ...account, comparison: true },
        () => {
          if (!controller.signal.aborted) setPhase("review");
        },
      );
      if (result.kind === "story" && !controller.signal.aborted) {
        onReady(result.manuscript, result.pictures);
        setSelected(null);
        setView("both");
        setShowIdeas(false);
        setPhase("read");
        dialog.current?.scrollTo(0, 0);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setPhase("confirm");
        setError(
          err instanceof Error && err.name !== "TimeoutError"
            ? err.message
            : "Writing took too long. Your saved drafts are safe.",
        );
      }
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function download() {
    if (!other) return;
    const prose = (draft: string[]) =>
      spreads
        .slice(1, -1)
        .map(({ lines }) => draft[lines[1]])
        .join("\n\n");
    const text = [
      title,
      plan.author && "By " + plan.author,
      ...earlier.flatMap((draft, i) => [label(i), prose(editorDraft(draft))]),
      label(earlier.length),
      prose(other),
      plan.dedication,
    ]
      .filter(Boolean)
      .join("\n\n");
    const file = document.createElement("a");
    file.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    file.download = title + " - drafts.txt";
    file.click();
    setTimeout(() => URL.revokeObjectURL(file.href), 1000);
  }

  return (
    <div className={s.trigger}>
      <button
        type="button"
        className={p.link}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Icon name={other ? "book" : "magic"} size={18} />
        {other ? "Compare drafts" : "Try another draft"}
      </button>
      <dialog
        ref={dialog}
        className={p.dialog + " " + s.compare}
        data-ready={reading}
        aria-labelledby="compare-title"
        onClose={() => {
          request.current?.abort();
          request.current = null;
          setPhase("read");
          setError("");
        }}
      >
        <header>
          <h2 id="compare-title">
            {reading || phase === "write" || phase === "review" ? title : "Try another draft?"}
          </h2>
          <button
            type="button"
            className={p.close}
            aria-label="Close comparison"
            onClick={() => dialog.current?.close()}
          >
            <Icon name="close" />
          </button>
          {reading && (
            <div className={s.controls}>
              <div role="group" aria-label="Show drafts">
                {(["earlier", "both", "new"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={option === view}
                    onClick={() => {
                      setView(option);
                      dialog.current?.scrollTo(0, 0);
                    }}
                  >
                    {option === "both"
                      ? "Compare"
                      : option === "earlier"
                        ? label(index)
                        : label(earlier.length)}
                  </button>
                ))}
              </div>
              <button type="button" className={p.link} onClick={download}>
                Download drafts
              </button>
              <button type="button" className={p.link} onClick={() => setPhase("confirm")}>
                <Icon name="magic" size={17} /> Try another draft
              </button>
            </div>
          )}
          {reading && storageFailed && (
            <p role="alert">This tab is out of storage. Download your drafts before leaving.</p>
          )}
          {reading && view === "new" && plan.alternatePictures && (
            <label className={s.showIdeas}>
              <input
                type="checkbox"
                checked={showIdeas}
                onChange={(event) => {
                  setShowIdeas(event.target.checked);
                  dialog.current?.scrollTo(0, 0);
                }}
              />
              Show picture ideas
            </label>
          )}
          {reading && view !== "new" && (
            <div className={s.headings}>
              {earlier.length > 1 ? (
                <select
                  aria-label="Earlier draft"
                  value={index}
                  onChange={(event) => {
                    setSelected(Number(event.target.value));
                    dialog.current?.scrollTo(0, 0);
                  }}
                >
                  {earlier.map((_, i) => (
                    <option key={i} value={i}>
                      {label(i)}
                    </option>
                  ))}
                </select>
              ) : (
                <strong>Original</strong>
              )}
              {view === "both" && <strong>{label(earlier.length)} · Newest</strong>}
            </div>
          )}
        </header>
        {reading && other ? (
          <div className={s.story} data-view={view}>
            {spreads.slice(1, -1).map(({ lines: [, line], label }, scene) => (
              <div key={line} role="group" aria-label={label}>
                {view !== "new" && <p>{original[line]}</p>}
                {view !== "earlier" && (
                  <p>
                    {other[line]}
                    {view === "new" && showIdeas && plan.alternatePictures?.[scene] && (
                      <small className={s.idea}>
                        <Icon name="brush" size={17} />
                        {plan.alternatePictures[scene].picture}
                      </small>
                    )}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : phase === "write" || phase === "review" ? (
          <div className={s.wait}>
            <StoryProgress reviewing={phase === "review"} />
            <button type="button" className={p.link} onClick={() => dialog.current?.close()}>
              Stop waiting
            </button>
          </div>
        ) : (
          <>
            <p>
              We’ll keep your cover and use the same details for <strong>{title}</strong>. You can
              compare the new story with any earlier draft.
            </p>
            <p>
              This local test uses two OpenAI text requests for writing and review. Your photos stay
              here.
            </p>
            {error && <p role="alert">{error}</p>}
            <div className={p.actions}>
              <button
                type="button"
                className={p.link}
                onClick={() => (other ? setPhase("read") : dialog.current?.close())}
              >
                Cancel
              </button>
              <button type="button" className={p.primary} onClick={write}>
                Write new draft
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
