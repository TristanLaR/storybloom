import Image from "next/image";
import type { RefObject } from "react";
import { storyProfile, type StoryBrief, type StoryPart } from "../../../../convex/lib/storyArc";
import { BOOK_SPECS } from "../../../../convex/lib/config";
import { mapScenes, spreads, storyQuestion } from "./story-layout";
import { Icon } from "./icons";
import p from "./planner.module.css";
import s from "./story-map.module.css";

const marks = {
  opening: (
    <>
      <path
        fill="#ffb52c"
        d="m21 1 3 7 7-4-1 8 9 1-6 7 6 5-9 2 2 9-8-4-4 7-4-7-8 3 2-8-9-3 6-5-5-6 9-1-1-8 7 5z"
      />
      <circle cx="20" cy="20" r="11" fill="#ffda57" />
      <path
        d="M14 21q6 8 12 0"
        stroke="#9a4f1a"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </>
  ),
  obstacle: (
    <>
      <path fill="#7799d5" d="M10 26C0 26-1 12 9 12 11-1 29 0 31 12c11 0 10 13 1 13z" />
      <path
        d="M6 20Q4 15 12 15Q13 7 20 7"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
        stroke="#b3d9f6"
      />
      <path fill="#ffb523" d="M20 18h9l-7 9h5L14 40l4-10-5-1z" />
    </>
  ),
  choice: (
    <>
      <path fill="#1b8b7b" d="m3 21 10 3L35 5 17 27l5 10L38 3z" />
      <path d="m3 21 35-18-25 21zm14 6L38 3 22 37z" fill="#64c7b0" />
      <path
        d="M14 28 9 32M8 26l-5 3m11 4-2 4"
        fill="none"
        stroke="#167464"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </>
  ),
  payoff: (
    <>
      <path
        d="M21 37C15 32 2 24 2 14 2 3 14-1 20 10c7-11 20-6 18 5-1 8-11 18-17 22"
        fill="#ef5944"
      />
      <path fill="none" stroke="#ffac87" strokeWidth="3" strokeLinecap="round" d="M7 16q-1-8 7-7" />
    </>
  ),
} satisfies Record<StoryPart, React.ReactNode>;

function Mark({ id }: { id: StoryPart }) {
  return (
    <svg aria-hidden="true" className={s.mark} viewBox="0 0 40 40">
      {marks[id]}
    </svg>
  );
}

export function StoryMap({
  text,
  cover,
  spread,
  hero,
  preferences,
  dialog,
  go,
  openMap,
}: {
  text: string[];
  cover?: string;
  spread: number;
  hero?: string;
  preferences?: StoryBrief;
  dialog: RefObject<HTMLDialogElement | null>;
  go: (spread: number) => void;
  openMap: () => void;
}) {
  const pattern = preferences && storyProfile(preferences).pattern;
  const parts = mapScenes(text, pattern);
  const end = spreads.length - 1;
  function jump(index: number) {
    dialog.current?.close();
    go(index);
  }
  const coverLink = (
    <button
      type="button"
      className={s.stop}
      aria-current={spread === 0 ? "page" : undefined}
      onClick={() => jump(0)}
    >
      {cover ? (
        <Image src={cover} alt="" width={32} height={32} unoptimized />
      ) : (
        <Icon name="book" />
      )}{" "}
      Front cover <small>1</small>
    </button>
  );
  const noteLink = (
    <button
      type="button"
      className={s.stop}
      aria-current={spread === end ? "page" : undefined}
      onClick={() => jump(end)}
    >
      <Icon name="edit" size={18} /> Dedication <small>{BOOK_SPECS.totalPages}</small>
    </button>
  );
  return (
    <>
      <nav className={s.map} aria-label="Story map">
        <div className={s.head}>
          <h2>Story map</h2>
          <button type="button" aria-haspopup="dialog" className={p.link} onClick={openMap}>
            All pages
          </button>
        </div>
        {coverLink}
        {parts.map((part) => {
          const active = spread >= part.first && spread <= part.last;
          const gap = part.scenes.find((scene) => !scene.excerpt);
          return (
            <button
              type="button"
              key={part.id}
              className={s.stop}
              aria-current={active ? "location" : undefined}
              onClick={() => jump(gap?.spread ?? part.first)}
            >
              <Mark id={part.id} />
              {part.title}
              {gap ? (
                <small className={s.missing}>Fill p. {gap.page}</small>
              ) : (
                <small>{part.range}</small>
              )}
            </button>
          );
        })}
        {noteLink}
      </nav>
      <dialog ref={dialog} className={p.dialog + " " + s.all} aria-labelledby="map-title">
        <div className={s.top}>
          <h2 id="map-title">Story map</h2>
          <button
            type="button"
            aria-label="Close story map"
            className={p.close}
            onClick={() => dialog.current?.close()}
          >
            <Icon name="close" />
          </button>
          <p>Choose a line to open that part of your book.</p>
        </div>
        <div className={s.ends}>
          {coverLink}
          {noteLink}
        </div>
        <div className={s.parts}>
          {parts.map((part) => (
            <section key={part.id}>
              <h3>
                <Mark id={part.id} />
                {part.title}
              </h3>
              <p>{storyQuestion(part.id, hero, pattern)}</p>
              {part.scenes.map(({ page, spread: index, excerpt }) => (
                <button
                  key={index}
                  type="button"
                  aria-current={spread === index ? "page" : undefined}
                  onClick={() => jump(index)}
                >
                  <small>
                    {page - 1}–{page}
                  </small>
                  <span className={!excerpt ? s.missing : undefined}>
                    {excerpt || "Add words to page " + page}
                  </span>
                </button>
              ))}
            </section>
          ))}
        </div>
      </dialog>
    </>
  );
}
