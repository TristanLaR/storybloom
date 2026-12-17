"use client";

import { useState, useRef } from "react";

import { CoverPreview, DedicationPage, type CoverProps } from "./book-workspace";
import p from "./planner.module.css";
import {
  currentPicture,
  type PictureIdea,
  dedicationLimit,
  pageTextLimit,
} from "../../../../convex/lib/bookLayout";
import Image from "next/image";
import { spreadForLine, spreads } from "./story-layout";
import { Icon } from "./icons";
import s from "./studio.module.css";

type Props = CoverProps & {
  openMap: () => void;
  spread: number;
  setSpread: (index: number) => void;
  text: string[];
  pictures?: PictureIdea[];
  reading: boolean;
  setReading: (reading: boolean) => void;
  readonly: boolean;
  invalid: number;
  edit: (index: number, value: string) => void;
  undo?: () => void;
  redo?: () => void;
};

export function Manuscript({
  openMap,
  spread,
  setSpread,
  title,
  cover,
  byline,
  text,
  pictures,
  reading,
  setReading,
  readonly,
  invalid,
  edit,
  undo,
  redo,
}: Props) {
  const [size, setSize] = useState(1);
  const { label, lines } = spreads[spread];
  const lastPage = lines.length === 1;
  const note = text.at(-1) ?? "";
  const index = lines[1] ?? -1;
  const max = pageTextLimit(index + 2);
  const line = text[index];
  const idea = pictures?.[spread - 1];
  const picture = index >= 0 && currentPicture(idea, line);
  const bad = invalid === index;
  const readingPosition = useRef<number | null>(null);
  function editPassage(i: number) {
    readingPosition.current = i;
    setSpread(spreadForLine(i));
    setReading(false);
    requestAnimationFrame(() => {
      document.getElementById("story-line-" + i)?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  }
  function changeMode(read: boolean) {
    if (read === reading) return;
    setReading(read);
    if (read && index === readingPosition.current) {
      readingPosition.current = null;
      requestAnimationFrame(() => {
        const passage = document.getElementById("read-line-" + index);
        passage?.focus({ preventScroll: true });
        passage?.scrollIntoView({ block: "center", behavior: "instant" });
      });
      return;
    }
    readingPosition.current = null;
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  return (
    <section className={s.paper} aria-label="Story draft" data-reading={reading}>
      <div className={s.tools}>
        <div className={s.modes} role="group" aria-label="Story view">
          <button type="button" aria-pressed={!reading} onClick={() => changeMode(false)}>
            <Icon name="edit" size={17} />
            Edit pages
          </button>
          <button type="button" aria-pressed={reading} onClick={() => changeMode(true)}>
            <Icon name="book" size={18} />
            Read story
          </button>
        </div>
        {reading ? (
          <div className={s.history}>
            <button
              type="button"
              title="Smaller text"
              aria-label="Smaller text"
              disabled={!size}
              onClick={() => setSize(size - 1)}
            >
              A−
            </button>
            <button
              type="button"
              title="Larger text"
              aria-label="Larger text"
              disabled={size === 3}
              onClick={() => setSize(size + 1)}
            >
              A+
            </button>
          </div>
        ) : (
          <div className={s.history}>
            <button
              type="button"
              aria-label="Undo"
              title="Undo"
              onClick={undo}
              disabled={!undo || readonly}
            >
              <Icon name="undo" />
            </button>
            <button
              type="button"
              aria-label="Redo"
              title="Redo"
              onClick={redo}
              disabled={!redo || readonly}
            >
              <Icon name="redo" />
            </button>
          </div>
        )}
      </div>
      {reading ? (
        <div className={s.words} data-size={size}>
          <h2>{title}</h2>
          <svg className={s.flourish} viewBox="0 0 168 16" aria-hidden="true">
            <path
              fill="#ffbf38"
              d="M0 10Q31 3 76 8Q34 7 0 10M168 10Q137 3 92 8Q134 7 168 10M84 0Q85 7 91 8Q85 9 84 16Q83 9 77 8Q83 7 84 0"
            />
          </svg>
          {spreads.slice(1, -1).map(({ lines: [, i] }) => (
            <p key={i}>
              <button
                type="button"
                className={s.passage}
                id={"read-line-" + i}
                onClick={() => editPassage(i)}
                aria-describedby={"read-action-" + i}
              >
                {text[i].trim() || <span className={s.blank}>Add words to page {i + 2}</span>}
                <span id={"read-action-" + i} className={s.pen}>
                  <Icon name="edit" size={16} />
                  <span className="sr-only">Edit page {i + 2}</span>
                </span>
              </button>
            </p>
          ))}
          <div className={s.ending}>
            <Icon name="heart" size={18} />
          </div>
          {note.trim() && <p className={s.readNote}>{note.trim()}</p>}
          <button
            type="button"
            className={p.link + " " + s.reviewNote}
            onClick={() => {
              setSpread(spreads.length - 1);
              changeMode(false);
            }}
          >
            {note.trim() ? "Review dedication" : "Add a dedication"}
            <Icon name="next" size={17} />
          </button>
        </div>
      ) : (
        <>
          {!spread ? (
            <div className={s.frontCover}>
              <CoverPreview title={title} cover={cover} byline={byline} />
            </div>
          ) : lastPage ? (
            <>
              <div className={s.spread} data-pair="false" aria-label={label} role="group">
                <DedicationPage note={note} />
              </div>
              <EditDedication
                note={note}
                disabled={readonly}
                onDone={(value) => edit(lines[0], value)}
              />
            </>
          ) : (
            <div key={spread} className={s.spread} data-pair="true" aria-label={label} role="group">
              <div className={s.artSpace}>
                <Image unoptimized src="/storybloom/palette.webp" width={88} height={88} alt="" />
                {picture ? (
                  <p className={s.pictureIdea}>{picture}</p>
                ) : (
                  <span>
                    {idea ? "We’ll illustrate your updated words" : "Your illustration goes here"}
                  </span>
                )}
                <small>
                  {picture ? "Picture idea · " : ""}Page {lines[0] + 2}
                </small>
              </div>
              <div className={s.page} data-invalid={bad}>
                <label htmlFor={"story-line-" + index}>
                  <Icon name="edit" size={16} />
                  Page {index + 2}
                </label>
                <textarea
                  id={"story-line-" + index}
                  rows={3}
                  maxLength={max}
                  aria-invalid={bad}
                  aria-describedby={bad ? "page-error" : undefined}
                  readOnly={readonly}
                  value={line}
                  placeholder="Write this part of your story…"
                  onChange={(e) => edit(index, e.target.value)}
                  ref={(el) => {
                    if (!el || CSS.supports("field-sizing", "content")) return;
                    el.style.height = "auto";
                    el.style.height = el.scrollHeight + 3 + "px";
                  }}
                />
                {bad ? (
                  <small id="page-error" role="alert">
                    Add words to this page.
                  </small>
                ) : (
                  line.length > max - 20 && <small>{max - line.length} characters left</small>
                )}
              </div>
            </div>
          )}
          <nav className={s.turn} data-front={!spread} aria-label="Story pages">
            {!spread ? (
              <>
                <button type="button" className={p.primary} onClick={() => setSpread(1)}>
                  Open book <Icon name="next" size={19} />
                </button>
                <button
                  className={s.mobileMap + " " + p.link}
                  type="button"
                  aria-haspopup="dialog"
                  onClick={openMap}
                >
                  <Icon name="book" size={17} /> Story map
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-label="Previous pages"
                  onClick={() => setSpread(spread - 1)}
                >
                  <Icon name="back" size={21} />
                </button>
                <button
                  type="button"
                  className={s.picker}
                  onClick={openMap}
                  aria-haspopup="dialog"
                  aria-label={"Story map, " + label}
                >
                  <Icon name="book" size={18} />
                  <span aria-live="polite">{label}</span>
                  <Icon name="down" size={14} />
                </button>
                <button
                  type="button"
                  aria-label="Next pages"
                  disabled={lastPage}
                  onClick={() => setSpread(spread + 1)}
                >
                  <Icon name="next" size={21} />
                </button>
              </>
            )}
          </nav>
        </>
      )}
    </section>
  );
}

function EditDedication({
  note,
  disabled,
  onDone,
}: {
  note: string;
  disabled: boolean;
  onDone: (value: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(note);
  return (
    <>
      <button
        className={p.link + " " + s.editNote}
        type="button"
        disabled={disabled}
        onClick={() => {
          setValue(note);
          dialog.current?.showModal();
          field.current?.focus();
        }}
      >
        <Icon name={note.trim() ? "edit" : "plus"} size={16} />
        {note.trim() ? "Edit dedication" : "Add a dedication"}
      </button>
      <dialog ref={dialog} className={p.dialog + " " + s.confirm} aria-labelledby="note-heading">
        <h2 id="note-heading">A note for your reader</h2>
        <p>Leave it blank for just the StoryBloom credit.</p>
        <label className={p.field}>
          Dedication <span>(optional)</span>
          <textarea
            ref={field}
            rows={5}
            maxLength={dedicationLimit}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="For all the places we’ll go together…"
          />
        </label>
        <div className={p.actions}>
          <button type="button" className={p.link} onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button
            type="button"
            className={p.primary}
            onClick={() => {
              if (value.trim() !== note) onDone(value.trim());
              dialog.current?.close();
            }}
          >
            Done
          </button>
        </div>
      </dialog>
    </>
  );
}
