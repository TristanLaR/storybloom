import Image from "next/image";
import type { ButtonHTMLAttributes } from "react";
import type { SavedCharacter } from "./characters";
import { PortraitPainting } from "./portrait-painting";
import s from "./story.module.css";
import l from "./library.module.css";

export function isPainting(character: SavedCharacter) {
  return character.portraitStatus === "queued" || character.portraitStatus === "drawing";
}

export function Artwork({ character }: { character: SavedCharacter }) {
  if (isPainting(character)) return <PortraitPainting />;
  const src = character.portraitUrl || character.photoUrls[0];
  return src ? (
    <Image unoptimized src={src} alt="" width={640} height={640} />
  ) : (
    <span className={l.initial}>{Array.from(character.name)[0]?.toUpperCase()}</span>
  );
}

export function CharacterNotes({ character }: { character: SavedCharacter }) {
  const { age, pronouns, photoUrls, appearance, description, relationship } = character;
  const facts = [
    age && "Age " + age,
    pronouns,
    photoUrls.length > 0 && photoUrls.length + (photoUrls.length === 1 ? " photo" : " photos"),
  ]
    .filter(Boolean)
    .join(" · ");
  const notes = [relationship, appearance, character.illustrationNotes, description]
    .filter(Boolean)
    .join("\n");
  if (!facts && !notes) return null;
  return (
    <span className={l.bio}>
      {facts && <span className={l.facts}>{facts}</span>}
      {notes && <span className={l.notes}>{notes}</span>}
    </span>
  );
}

export function portraitStatus(character: SavedCharacter) {
  if (isPainting(character)) return "Painting portrait…";
  switch (character.portraitStatus) {
    case "failed":
      return "Painting didn’t finish. Try again.";
    case "unavailable":
      return "Portraits are offline.";
    case "limited":
      return "Please try again in a few minutes.";
  }
}

type CardProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  character: SavedCharacter;
  heading: "h2" | "h3";
};

export function CharacterCard({ character, heading: Heading, children, ...props }: CardProps) {
  const status = portraitStatus(character);
  return (
    <article className={l.character}>
      <Heading>
        <button type="button" className={l.card} {...props}>
          <span className={l.stamp} aria-hidden="true">
            <Artwork character={character} />
            {!status && <CharacterNotes character={character} />}
          </span>
          <span className={s.title + " " + l.nameplate}>{character.name}</span>
          {children}
        </button>
      </Heading>
      {status && (
        <p className={l.paintStatus} role="status">
          {status}
        </p>
      )}
    </article>
  );
}
