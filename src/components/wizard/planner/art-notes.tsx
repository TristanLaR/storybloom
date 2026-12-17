import { useRef, useState, type FormEvent } from "react";
import { illustrationNotesLimit } from "../../../../convex/lib/photoLimits";
import type { Choices } from "./story-choices";
import { Icon } from "./icons";
import p from "./planner.module.css";
import s from "./studio.module.css";

export function ArtNotes({
  cast,
  save,
  disabled,
}: {
  cast: Choices["characters"];
  save: (notes: string[]) => void | Promise<void>;
  disabled: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const notes = new FormData(e.currentTarget).getAll("look").map((value) => String(value).trim());
    setSaving(true);
    setError(false);
    try {
      await save(notes);
      dialog.current?.close();
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        className={p.link + " " + s.refine}
        type="button"
        disabled={disabled}
        onClick={() => {
          setError(false);
          dialog.current?.querySelector("form")?.reset();
          dialog.current?.showModal();
        }}
      >
        <Icon name="edit" size={17} />
        <span>Refine character details</span>
        <span>Art notes</span>
      </button>
      <dialog
        className={p.dialog + " " + s.artNotes}
        ref={dialog}
        aria-labelledby="art-notes-heading"
        onCancel={(e) => {
          if (saving) e.preventDefault();
        }}
      >
        <button
          type="button"
          className={p.close}
          aria-label="Close"
          disabled={saving}
          onClick={() => dialog.current?.close()}
        >
          <Icon name="close" />
        </button>
        <h2 id="art-notes-heading">What should we get just right?</h2>
        <p>
          Describe a familiar smile, a hairline or a favorite outfit. We’ll use these notes for this
          book’s illustrations. Your preview and saved portraits stay as they are.
        </p>
        <form onSubmit={apply}>
          {cast.map(({ name, illustrationNotes }, index) => (
            <label key={index} className={p.field}>
              {name}
              <textarea
                name="look"
                maxLength={illustrationNotesLimit}
                rows={2}
                readOnly={saving}
                defaultValue={illustrationNotes ?? ""}
                placeholder="Details to keep or change…"
              />
            </label>
          ))}
          {error && (
            <p role="alert">We couldn’t save your notes. Check your details and try again.</p>
          )}
          <div className={p.actions}>
            <button
              type="button"
              className={p.back}
              disabled={saving}
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button type="submit" className={p.primary} disabled={saving}>
              {saving ? "Saving…" : "Save notes"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
