"use client";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/wizard/planner/icons";
import s from "./story.module.css";

export function Dialog({
  title,
  children,
  onCancel,
  busy = false,
  art,
}: {
  title: string;
  children: ReactNode;
  onCancel: () => void;
  busy?: boolean;
  art?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // Close before unmount so the browser can return focus to the opener.
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={s.dialog}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div>
        <button
          type="button"
          aria-label="Close"
          className={s.close}
          disabled={busy}
          onClick={onCancel}
        >
          <Icon name="close" />
        </button>
        {art}
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

export function RemoveDialog({
  kind,
  name,
  onConfirm,
  onCancel,
  busy,
  error,
}: {
  kind: "book" | "character" | "draft";
  name: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy: boolean;
  error: string;
}) {
  return (
    <Dialog title={"Delete this " + kind + "?"} onCancel={onCancel} busy={busy}>
      <p>
        “{name}” will be removed from your {kind === "character" ? "characters" : "bookshelf"} along
        with its creation history. This can’t be undone.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className={s.dialogActions}>
        <Button variant="outline" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="danger" isLoading={busy} onClick={onConfirm}>
          Delete {kind}
        </Button>
      </div>
    </Dialog>
  );
}
