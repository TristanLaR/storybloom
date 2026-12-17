"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BookWorkspace, type CoverProps } from "./book-workspace";
import { ArtNotes } from "./art-notes";
import { editorDraft, type PictureIdea } from "../../../../convex/lib/bookLayout";
import { StoryMap } from "./story-map";
import { Manuscript } from "./manuscript";
import { firstEmptySpread, spreadForLine, spreads } from "./story-layout";
import { StoryChoices, type Choices } from "./story-choices";
import { Icon } from "./icons";
import p from "./planner.module.css";
import s from "./studio.module.css";

type Props = CoverProps & {
  text: string[];
  pictures?: PictureIdea[];
  saveNotice?: string;
  comparison?: React.ReactNode;
  sample?: boolean;
  choices?: Choices;
  saveNotes: (notes: string[]) => void | Promise<void>;
  backToCover?: () => void;
  onChange?: (draft: string[]) => void;
  save: (draft: string[], approve: boolean) => Promise<void | string>;
};
type Intent = "approve" | "exit" | "home";

export function StoryEditor({
  text,
  pictures,
  comparison,
  saveNotice,
  title,
  cover,
  byline,
  sample,
  choices,
  saveNotes,
  save,
  onChange,
  backToCover,
}: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState(() => editorDraft(text, choices?.preferences.dedication));
  const [saved, setSaved] = useState(draft);
  const [reading, setReading] = useState(false);
  const [undo, setUndo] = useState<string[][]>([]);
  const [redo, setRedo] = useState<string[][]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState(-1);
  const [intent, setIntent] = useState<Intent>("approve");
  const dialog = useRef<HTMLDialogElement>(null);
  const mapDialog = useRef<HTMLDialogElement>(null);
  const last = useRef({ index: -1, time: 0 });
  const dirty = draft.some((line, i) => line !== saved[i]);
  const demo = !!(sample || backToCover);
  const [spread, setSpread] = useState(0);
  const lastPage = spreads.length - 1;
  const onCover = !reading && spread === 0;
  function openMap() {
    const map = mapDialog.current;
    if (!map) return;
    map.showModal();
    map.scrollTop = 0;
    map
      .querySelector("[aria-current=page]")
      ?.scrollIntoView({ block: "center", behavior: "instant" });
  }
  function visit(index: number) {
    setReading(false);
    setSpread(index);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(""), 4500);
    return () => window.clearTimeout(timeout);
  }, [message]);

  function change(next: string[]) {
    setDraft(next);
    setInvalid(-1);
    setMessage("");
    setError("");
    onChange?.(next);
  }

  function edit(index: number, value: string) {
    const time = Date.now();
    if (last.current.index !== index || time - last.current.time > 800)
      setUndo([...undo.slice(-49), draft]);
    last.current = { index, time };
    setRedo([]);
    change(draft.map((line, i) => (i === index ? value : line)));
  }
  function travel(forward: boolean) {
    const from = forward ? redo : undo;
    if (!from.length || busy) return;
    last.current.index = -1;
    setRedo(forward ? redo.slice(0, -1) : [...redo, draft]);
    setUndo(forward ? [...undo, draft] : undo.slice(0, -1));
    const target = from[from.length - 1];
    const changed = target.findIndex((line, i) => line !== draft[i]);
    if (changed >= 0) setSpread(spreadForLine(changed));
    change(target);
  }

  function leave(destination: Intent) {
    if (destination === "exit" && backToCover) backToCover();
    else router.push(destination === "home" ? "/" : demo ? "/book/new" : "/dashboard");
  }

  function valid() {
    const empty = firstEmptySpread(draft);
    if (empty < 0) return true;
    const i = spreads[empty].lines.at(-1)!;
    setReading(false);
    setSpread(empty);
    setInvalid(i);
    requestAnimationFrame(() => {
      const field = document.getElementById("story-line-" + i);
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return false;
  }
  function ask(action: Intent) {
    if (busy) return;
    if (action !== "approve" && !dirty) return leave(action);
    if (action === "approve" && !valid()) return;
    setIntent(action);
    dialog.current?.showModal();
  }

  async function submit(action?: Intent) {
    if (busy || (action === "approve" && !valid())) return;
    setError("");
    setMessage("");
    setBusy(true);
    last.current.index = -1;
    try {
      const feedback = await save(draft, action === "approve");
      setSaved(draft);
      if (action && action !== "approve") leave(action);
      else
        setMessage(
          feedback || (action === "approve" ? "Starting your illustrations…" : "Draft saved."),
        );
    } catch {
      setError("We couldn’t save this draft. Your edits are still here. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  const exitLabel = backToCover ? "Back to preview" : sample ? "Back to wizard" : "My books";
  const exitAction = (
    <button
      type="button"
      className={s.exit}
      disabled={busy}
      onClick={() => ask("exit")}
      aria-label={exitLabel}
      title={exitLabel}
    >
      <Icon name={backToCover ? "back" : "close"} size={21} />
    </button>
  );

  return (
    <BookWorkspace
      stage="Story"
      title="Shape your story"
      skipCheckout={!!backToCover}
      description={
        reading
          ? "Read it aloud. Tap any passage to edit it on its page."
          : onCover && backToCover && cover?.startsWith("/storybloom/")
            ? "This cover uses sample art. Open your book to edit the story and dedication."
            : !spread
              ? "Open your book to edit the story and add a dedication."
              : spread === lastPage
                ? "This last page is yours. Add a dedication or leave it blank."
                : "Edit the words on the right. We’ll illustrate the left page after you approve the story."
      }
      actions={
        <>
          <button
            className={p.exit + " " + s.save}
            type="button"
            disabled={busy}
            onClick={() => submit()}
          >
            {busy ? (
              <span className={p.spinner} />
            ) : (
              <Icon name={message && !dirty ? "check" : "save"} size={18} />
            )}
            {busy ? "Saving…" : message && !dirty ? "Saved" : "Save draft"}
          </button>
          {exitAction}
        </>
      }
      onHome={() => ask("home")}
    >
      {saveNotice && (
        <p className={p.syncNotice} role="status">
          {saveNotice}
        </p>
      )}
      <div
        className={s.desk}
        onKeyDown={(event) => {
          if ((event.target as HTMLElement).closest("dialog")) return;
          if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
            event.preventDefault();
            void submit();
            return;
          }
          if (
            !reading &&
            (event.metaKey || event.ctrlKey) &&
            !event.altKey &&
            ["z", "y"].includes(event.key.toLowerCase())
          ) {
            event.preventDefault();
            travel(event.shiftKey || event.key.toLowerCase() === "y");
          }
        }}
      >
        <div className={s.draft}>
          <Manuscript
            pictures={pictures}
            openMap={openMap}
            cover={cover}
            byline={byline}
            spread={spread}
            setSpread={setSpread}
            title={title}
            text={draft}
            reading={reading}
            setReading={setReading}
            readonly={busy}
            invalid={invalid}
            edit={edit}
            undo={undo.length ? () => travel(false) : undefined}
            redo={redo.length ? () => travel(true) : undefined}
          />
          {comparison}
          {choices && <StoryChoices choices={choices} />}
        </div>
        <aside className={s.side} aria-label="Your book">
          <StoryMap
            cover={cover}
            hero={choices?.characters[0]?.name}
            preferences={choices?.preferences}
            spread={reading ? -1 : spread}
            text={draft}
            dialog={mapDialog}
            go={visit}
            openMap={openMap}
          />
          {choices && <ArtNotes cast={choices.characters} save={saveNotes} disabled={busy} />}
          <div className={s.next}>
            {onCover ? (
              <>
                <p>Once you’re happy with the words, we’ll paint the 11 illustrations.</p>
              </>
            ) : (
              <>
                <p>Happy with the words and characters?</p>
                <button
                  type="button"
                  disabled={busy}
                  className={p.primary}
                  onClick={() => ask("approve")}
                >
                  <Icon name="brush" size={21} /> Illustrate my book <Icon name="next" size={20} />
                </button>
              </>
            )}
            {demo && (
              <small>{sample ? "Sample book" : "Local test"} · No images will be generated</small>
            )}
            {backToCover && (
              <button className={p.link} type="button" disabled={busy} onClick={() => ask("exit")}>
                Back to preview
              </button>
            )}
          </div>
        </aside>
      </div>
      {error && (
        <p className={s.feedback} role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className={s.feedback} role="status">
          {message}
        </p>
      )}
      <dialog ref={dialog} className={p.dialog + " " + s.confirm} aria-labelledby="confirm-heading">
        <button
          className={p.close}
          type="button"
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          <Icon name="close" />
        </button>
        <h2 id="confirm-heading">
          {intent === "approve" ? "Happy with the words?" : "Save before leaving?"}
        </h2>
        {intent === "approve" ? (
          <p>
            {demo
              ? "Try approving this draft. We’ll save your changes without creating images or spending credits."
              : "We’ll save your words and start illustrating the book. Finish your story edits before you approve."}
          </p>
        ) : (
          <p>
            {demo && !saveNotice
              ? "Keep your changes in this tab."
              : "Save your latest changes to My Books."}
          </p>
        )}
        <div className={p.actions}>
          <button type="button" className={p.link} onClick={() => dialog.current?.close()}>
            Keep editing
          </button>
          <button
            type="button"
            className={p.primary}
            onClick={() => {
              dialog.current?.close();
              void submit(intent);
            }}
          >
            {intent === "approve"
              ? demo
                ? "Try approval"
                : "Approve & illustrate"
              : "Save & exit"}
          </button>
        </div>
      </dialog>
    </BookWorkspace>
  );
}
