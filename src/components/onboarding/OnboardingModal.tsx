"use client";
import Image from "next/image";
import Link from "next/link";
import { PRICING, usd } from "../../../convex/lib/pricing";
import { Dialog } from "@/components/storybook/dialog";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/wizard/planner/icons";
import { starters } from "@/components/wizard/planner/starters";
import { useOnboarding } from "./OnboardingProvider";
import s from "@/components/storybook/story.module.css";
import t from "./tour.module.css";

const tour = [
  [
    "dragon-book",
    "Welcome to StoryBloom",
    "Turn the little details your reader loves into a picture book of their own. Try a cover for free before you decide.",
  ],
  [
    "portrait",
    "Who’s in the story?",
    "Give your hero a name, an age and a few favorite things. Describe how they look or add photos. Friends, pets and stuffed toys can come along, too.",
  ],
  [
    "wizard/world-2",
    "Where will they go?",
    "Mix story types, choose places to explore and set the mood. Pick who will read the story and whether you’d like it to rhyme.",
  ],
  [
    "palette",
    "From words to pictures",
    "Choose an art style and preview the cover. After checkout, read and edit the draft. When you approve the words, we’ll illustrate your book.",
  ],
  [
    "hardcover",
    "Start your story",
    "A digital book costs " +
      usd(PRICING.generation) +
      " USD and includes " +
      PRICING.includedRevisions +
      " illustration revisions. Extra revisions are " +
      usd(PRICING.regeneration) +
      " each.",
  ],
];

export function OnboardingModal() {
  const { currentStep, isOnboardingOpen, nextStep, prevStep, skipOnboarding, completeOnboarding } =
    useOnboarding();
  if (!isOnboardingOpen) return null;
  const [art, title, body] = tour[currentStep];
  const last = currentStep === tour.length - 1;
  return (
    <Dialog
      onCancel={skipOnboarding}
      title={title}
      art={
        !last && (
          <Image
            key={art}
            unoptimized
            className={t.art}
            width={300}
            height={176}
            alt=""
            src={"/storybloom/" + art + ".webp"}
          />
        )
      }
    >
      <p aria-live="polite">{body}</p>
      {last && (
        <div className={t.options}>
          {starters.map((item) => (
            <Link key={item.id} href={"/book/new?template=" + item.id} onClick={completeOnboarding}>
              <Image
                unoptimized
                alt=""
                src={"/storybloom/wizard/" + item.art + ".webp"}
                width={170}
                height={80}
              />
              {item.label}
            </Link>
          ))}
        </div>
      )}
      <div
        className={t.steps}
        aria-label={"Step " + (currentStep + 1) + " of " + tour.length}
        role="img"
      >
        {tour.map(([key], i) => (
          <span key={key} aria-current={currentStep === i ? "step" : undefined} />
        ))}
      </div>
      <div className={t.actions}>
        {currentStep === 0 ? (
          <button className={s.link} onClick={skipOnboarding}>
            Skip tour
          </button>
        ) : (
          <button className={s.link} onClick={prevStep}>
            Back
          </button>
        )}
        {last ? (
          <Link className={s.button} href="/book/new" onClick={completeOnboarding}>
            Open book creator <Icon name="next" size={18} />
          </Link>
        ) : (
          <Button onClick={nextStep}>
            Next <Icon name="next" size={18} />
          </Button>
        )}
      </div>
    </Dialog>
  );
}
