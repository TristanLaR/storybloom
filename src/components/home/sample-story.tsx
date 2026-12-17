"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import styles from "./home.module.css";
import { sampleKey } from "@/components/wizard/planner/plan";

const scenes = [
  {
    image: "forest",
    alt: "A shy dragon peeks out from behind a tree.",
    text: (hero: string) => (
      <>
        One morning, {hero} heard a sneeze so big it blew the petals off a daisy.
        <br />
        <br />
        “Sorry,” whispered a dragon from behind an oak. “I was trying to hide.”
      </>
    ),
  },
  {
    image: "hill",
    alt: "The child balances on one boot to show the dragon how to stretch out his wings.",
    text: (hero: string) => (
      <>
        “Everyone thinks I can fly,” he said. “But what if I fall?”
        <br />
        <br />
        {hero} held out both arms. “Then we’ll land in the daisies. Let’s try one little hop.”
      </>
    ),
  },
  {
    image: "flight",
    alt: "The two new friends soar above the castle in the sunset.",
    text: (hero: string) => (
      <>
        One little hop turned into two. On the third, the hill fell away.
        <br />
        <br />
        “Look!” called {hero} from the dragon’s back. “The castle’s as small as my boot!”
      </>
    ),
  },
  {
    image: "goodnight",
    alt: "Under the moon, the child sleeps curled up beside the dragon.",
    text: (hero: string) => (
      <>
        That night, the dragon tucked a wing around {hero}.<br />
        <br />
        “Same time tomorrow?” he whispered. And in the grass, a little daisy sneezed.
      </>
    ),
  },
];

function Picture({ page }: { page: number }) {
  const scene = scenes[page];
  return (
    <div className={styles.scene}>
      <Image
        src={`/storybloom/${scene.image}.webp`}
        alt={scene.alt}
        width={621}
        height={621}
        unoptimized
      />
    </div>
  );
}

function Paper({ page, hero }: { page: number; hero: string }) {
  return (
    <div className={styles.paper}>
      <p>{scenes[page].text(hero)}</p>
      <span aria-hidden="true">{page + 1}</span>
    </div>
  );
}

export function SampleStory() {
  const [name, setName] = useState("");
  const [page, setPage] = useState(0);
  const [previous, setPrevious] = useState<number>();
  const [single, setSingle] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const hero = name.trim() || "Lennon";

  function turn(to: number, animate = true) {
    if (to < 0 || to === page) return;
    setSingle(window.matchMedia("(max-width: 600px)").matches);
    setPrevious(
      animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? page : undefined,
    );
    setPage(to);
  }
  const backwards = previous !== undefined && previous > page;
  const left = previous !== undefined && (single ? backwards : !backwards) ? previous : page;
  const right = previous !== undefined && backwards ? previous : page;
  return (
    <section id="sample" className={styles.sample} aria-labelledby="sample-title">
      <div className={styles.sampleIntro}>
        <h2 id="sample-title">
          Step into
          <br /> the story
        </h2>
        <p>Try a name in this short sample and see who helps a shy dragon fly.</p>
        <label htmlFor="hero-name">Your hero’s name</label>
        <input
          id="hero-name"
          value={name}
          placeholder="Lennon"
          maxLength={24}
          autoComplete="off"
          onChange={(event) => {
            const value = event.target.value;
            setName(value);
            try {
              sessionStorage.setItem(sampleKey, value.trim());
            } catch {
              // Private browsing can disable storage. The sample still works in memory.
            }
          }}
        />
        <svg className={styles.plane} aria-hidden="true" viewBox="0 0 200 80" fill="none">
          <path
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="5 7"
            d="M2 30c13 14 59 49 95 31 31-15 15-48-6-31 C66 49 130 99 203 20"
          />
          <image
            href="/storybloom/plane.webp"
            x="184"
            y="-20"
            width="64"
            height="64"
            transform="rotate(-18 216 12)"
          />
        </svg>
      </div>
      <div
        className={styles.reader}
        role="group"
        aria-label="Sample story"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") turn((page + 1) % scenes.length, false);
          if (event.key === "ArrowLeft") turn(page - 1, false);
        }}
      >
        <div
          className={styles.spread}
          onTouchStart={(e) => {
            const t = e.touches[0];
            touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
          }}
          onTouchEnd={(e) => {
            const start = touch.current;
            touch.current = null;
            if (!start) return;
            const dx = e.changedTouches[0].clientX - start.x;
            if (
              Math.abs(dx) > 48 &&
              Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - start.y) * 1.5
            )
              turn(dx < 0 ? (page + 1) % scenes.length : page - 1);
          }}
        >
          <Picture page={left} />
          <Paper page={right} hero={hero} />
          {previous !== undefined && (
            <div
              key={page}
              className={styles.leaf}
              data-back={backwards}
              data-small={single}
              aria-hidden="true"
              onAnimationEnd={(e) => {
                if (e.currentTarget === e.target) setPrevious(undefined);
              }}
            >
              <div className={styles.front}>
                {single && <Picture page={backwards ? page : previous} />}
                <Paper page={backwards ? page : previous} hero={hero} />
              </div>
              {!single && (
                <div className={styles.reverse}>
                  <Picture page={backwards ? previous : page} />
                </div>
              )}
            </div>
          )}
          <span className={styles.ribbon} aria-hidden="true" />
        </div>
        <div className={styles.controls}>
          <button
            type="button"
            aria-label="Previous page"
            disabled={page === 0}
            onClick={(e) => turn(page - 1, e.detail !== 0)}
          >
            <Chevron />
          </button>
          <span aria-live="polite" aria-atomic="true">
            Page {page + 1} of {scenes.length}
          </span>
          <button
            type="button"
            aria-label={page === scenes.length - 1 ? "Read again" : "Next page"}
            onClick={(e) => turn((page + 1) % scenes.length, e.detail !== 0)}
          >
            {page === scenes.length - 1 ? (
              <svg
                aria-hidden="true"
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 5v6h6M3 11a9 9 0 1 1 2.5 8" />
              </svg>
            ) : (
              <Chevron />
            )}
          </button>
        </div>
      </div>
    </section>
  );
}

function Chevron() {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}
