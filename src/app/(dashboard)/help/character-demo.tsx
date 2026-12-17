"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Icon } from "@/components/wizard/planner/icons";
import { PortraitPainting } from "@/components/storybook/portrait-painting";
import c from "./character-demo.module.css";

const steps = [
  "Choose Add photos or paste a photo.",
  "Pick different angles of the same person.",
  "Tap the clearest view to make it the main one.",
  "Add their name, age and pronouns.",
  "Pick an outfit, then choose Add character.",
  "We’ll paint their portrait in the background.",
  "Find their portrait in My characters.",
];

function ExamplePhoto({ front = false }: { front?: boolean }) {
  return (
    <span className={c.photo} data-front={front}>
      <Image
        unoptimized
        width={168}
        height={168}
        src={front ? "/storybloom/hill.webp" : "/storybloom/flight.webp"}
        alt=""
      />
    </span>
  );
}

export function CharacterDemo({ playing }: { playing: boolean }) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setFrame((frame + 1) % steps.length), frame === 5 ? 3850 : 2300);
    return () => clearTimeout(timer);
  }, [playing, frame]);
  const step = playing ? frame : 4;
  return (
    <span aria-hidden="true" className={c.stage} data-step={step}>
      {step === 1 ? (
        <span className={c.sheet}>
          <b>Choose photos</b>
          <span className={c.choices}>
            {[false, true].map((front, i) => (
              <span key={i}>
                <ExamplePhoto front={front} />
                <i>
                  <Icon name="check" size={17} />
                </i>
              </span>
            ))}
          </span>
          <span className={c.add}>Add 2 photos</span>
        </span>
      ) : step >= 5 ? (
        <span className={c.sheet}>
          <b>My characters</b>
          <span className={c.result}>
            {step === 5 ? (
              <span className={c.painting}>
                <PortraitPainting />
              </span>
            ) : (
              <Image unoptimized src="/storybloom/portrait.webp" alt="" width={150} height={150} />
            )}
            <b>Lennon</b>
          </span>
        </span>
      ) : (
        <span className={c.sheet}>
          <b>Meet someone new</b>
          <span className={c.form}>
            <span className={c.upload}>
              {step === 0 ? (
                <>
                  <Image
                    unoptimized
                    src="/storybloom/portrait.webp"
                    alt=""
                    width={116}
                    height={116}
                  />
                  <strong>
                    <Icon name="camera" size={13} /> Add photos
                  </strong>
                  <u>Paste photo</u>
                </>
              ) : (
                <>
                  <span className={c.main}>
                    <ExamplePhoto front={step !== 2} />
                    <i>✓ Main</i>
                  </span>
                  <span className={c.extra}>
                    <ExamplePhoto front={step === 2} />
                  </span>
                  <strong>+ Add another</strong>
                </>
              )}
            </span>
            <span className={c.fields}>
              Name or nickname<span>{step >= 3 ? "Lennon" : "Name"}</span>
              Age &amp; pronouns
              <span>{step >= 3 ? "5 years · She / her" : "Age in years · Use name"}</span>
              Illustration details<span>{step >= 4 ? "A red scarf" : "…"}</span>
              {step >= 4 && <span className={c.add}>Add character</span>}
            </span>
          </span>
        </span>
      )}
      {playing && step < 5 && (
        <svg className={c.cursor} width="22" height="26" viewBox="0 0 22 26">
          <path d="M1 1v21l6-6 5 9 4-2-5-9 9-1Z" fill="#122d4c" stroke="white" strokeWidth="1.3" />
        </svg>
      )}
      {playing && (
        <span className={c.caption} key={step}>
          {steps[step]}
        </span>
      )}
    </span>
  );
}
