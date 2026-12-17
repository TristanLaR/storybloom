"use client";

import { useState, useSyncExternalStore } from "react";
import { StoryEditor } from "@/components/wizard/planner/story-editor";
import { editorDraft, scenePages } from "../../../../../../convex/lib/bookLayout";

const storageKey = "storybloom:sample-editor:v1";
const notesKey = storageKey + ":art-notes";

// Preserve the original line breaks when the editor joins each pair on the right.
const sample = [
  "Lennon had one last job before bed. Somebody had to say good night to the whole farm.",
  "“Come on, Pink Bunny. You do the little ones.”",
  "At the barn, Lennon stood on tiptoe. “Good night, cows!”",
  "“MOOOO!” The barn door rattled. So did Lennon’s knees.",
  "At the pond, Lennon called, “Good night, ducks!”",
  "“QUACK, QUACK, QUACK!” Even the duck asleep on one foot had something to say.",
  "Behind the henhouse, a tiny yellow chick peeked out of the grass.",
  "“Your turn,” Lennon whispered into one long pink ear.",
  "Pink Bunny didn’t say a word.",
  "Lennon gave Pink Bunny a squeeze. Nothing. Not even a squeak.",
  "“I can do it for you. GOOD NI—”",
  "The chick vanished under a leaf.",
  "Lennon sat down in the grass. “Oh. Was I too loud?”",
  "The leaf shook a little.",
  "Lennon laid Pink Bunny beside the leaf. One soft ear flopped over the edge.",
  "Out came a beak. Then two shiny eyes. Then the whole fluffy chick.",
  "The chick wriggled under that pink ear, turned around twice and tucked in its toes.",
  "“Oh,” said Lennon. “That’s how you say good night.”",
  "Lennon waited until the little yellow ball was fast asleep, then traded the ear for a blanket of straw.",
  "",
  "Back in bed, Lennon felt something soft flop across one cheek.",
  "It was a very good good night.\nAnd a very quiet one.",
];

const facingWords = editorDraft(sample);
const pictures = [
  "At the farm gate, Lennon holds Pink Bunny up to see the last streak of sunlight over the barn.",
  "The cows call back. A loose latch jumps on the barn door beside Lennon’s wobbling knees.",
  "A duck balances on one foot, beak wide open. Ripples spread across the pond.",
  "Lennon whispers into Pink Bunny’s ear as a yellow chick peeks through the grass.",
  "Lennon presses both thumbs against Pink Bunny’s soft belly and listens.",
  "The tip of a yellow tail disappears beneath a broad green leaf as Lennon calls out.",
  "Lennon sits very still, chin on knees, watching the little leaf tremble.",
  "Pink Bunny’s ear drapes over the leaf. A tiny beak and two bright eyes peep out underneath.",
  "The chick nestles under the pink ear like a quilt. Lennon smiles without a sound.",
  "Lennon gently slips straw over the sleeping chick and lifts Pink Bunny away.",
  "In bed, Pink Bunny’s ear rests against Lennon’s cheek just as it rested on the chick.",
].map((picture, index) => ({ picture, text: facingWords[index * 2 + 1] }));

const subscribe = () => () => {};

function readSample(): { scenes: string[]; dedication: string } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    if (
      Array.isArray(saved?.scenes) &&
      saved.scenes.length === scenePages &&
      saved.scenes.every((line: unknown) => typeof line === "string") &&
      typeof saved.dedication === "string"
    )
      return saved;
    if (
      Array.isArray(saved) &&
      saved.length === scenePages + 1 &&
      saved.every((line) => typeof line === "string")
    )
      return { scenes: saved, dedication: "" };
  } catch {
    // The editor is still usable if browser storage is unavailable.
  }
  return {
    scenes: sample,
    dedication: "For Lennon, who always has room for one more good night.\nLove, Mom and Dad",
  };
}

function readNotes(): string[] {
  try {
    const notes = JSON.parse(sessionStorage.getItem(notesKey) ?? "null");
    if (Array.isArray(notes) && notes.every((value) => typeof value === "string")) return notes;
  } catch {}
  return [];
}

export function SampleEditor() {
  const [notes, setNotes] = useState(readNotes);
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (!ready) return <p role="status">Opening your sample story…</p>;
  const draft = readSample();

  return (
    <StoryEditor
      title="The Quietest Good Night"
      text={draft.scenes}
      pictures={pictures}
      saveNotes={(values) => {
        sessionStorage.setItem(notesKey, JSON.stringify(values));
        setNotes(values);
      }}
      choices={{
        characters: [
          { name: "Lennon", illustrationNotes: notes[0] },
          { name: "Pink Bunny", illustrationNotes: notes[1] },
        ],
        setting: { timeOfDay: "Sunset" },
        artStyle: "Watercolor",
        preferences: {
          age: 4,
          dedication: draft.dedication,
          genres: ["Bedtime"],
          places: ["On the farm"],
          moods: ["Cozy", "Playful"],
          reader: "An adult reads aloud",
          voice: "Lots of dialogue",
          goals: ["Practice kindness"],
          details: "Lennon and Pink Bunny say good night to the farm animals.",
        },
      }}
      cover="/storybloom/quietest-good-night.webp"
      byline="For Lennon"
      sample
      save={async (text, approve) => {
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({ scenes: text.slice(0, -1), dedication: text.at(-1) }),
        );
        return approve
          ? "Sample approved and saved in this tab. In a purchased book, illustration would start now."
          : "Sample draft saved in this tab.";
      }}
    />
  );
}
