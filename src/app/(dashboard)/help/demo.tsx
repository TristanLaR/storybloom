"use client";
import { CharacterDemo } from "./character-demo";
import Image from "next/image";
import { useState } from "react";
import h from "./help.module.css";

export function Demo({ name, label }: { name: string; label: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <button
      type="button"
      className={h.demo}
      onClick={() => setPlaying(!playing)}
      aria-label={(playing ? "Stop demo — " : "Play demo — ") + label}
    >
      {name === "character" ? (
        <CharacterDemo key={playing ? "play" : "preview"} playing={playing} />
      ) : (
        <Image
          alt=""
          unoptimized
          width={600}
          height={350}
          src={"/storybloom/help/" + name + (playing ? ".gif" : ".webp")}
        />
      )}
      <span className={h.play}>
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="currentColor">
          <path d={playing ? "M4 4h12v12H4Z" : "M5 2l13 8-13 8Z"} />
        </svg>
        {playing ? "Stop" : "Play demo"}
      </span>
    </button>
  );
}
