import { PRICING, hardcoverEstimate, usd } from "../../convex/lib/pricing";
import type { Metadata } from "next";
import { fraunces, nunito } from "@/components/home/fonts";
import Image from "next/image";
import Link from "next/link";
import { DraftLabel } from "@/components/storybook/draft-label";
import { CreateBookLink } from "@/components/storybook/elements";
import { AccountLink, Navigation } from "@/components/home/navigation";
import { SampleStory } from "@/components/home/sample-story";
import styles from "@/components/home/home.module.css";

export const metadata: Metadata = {
  title: "StoryBloom | Personalized children’s books",
  description:
    "Meet a shy dragon, try your child’s name in a sample story, and start planning a personalized picture book together.",
  icons: { icon: "/storybloom/bloom.svg" },
};

const steps = [
  {
    image: "portrait",
    title: "Meet your hero",
    text: "Start with your child’s name and the little details that make them who they are. Add a photo if you like.",
  },
  {
    image: "palette",
    title: "Pick an adventure",
    text: "Choose a setting, a theme, and an illustration style. A moonlit forest in watercolor? It’s up to you.",
  },
  {
    image: "hardcover",
    title: "Make it yours",
    text: "Read through the story, fine-tune the words and pictures, and turn it into a keepsake for your bookshelf.",
  },
];

const questions = [
  {
    question: "Can I try it before signing up?",
    answer: (
      <>
        Yes. Put a first name or nickname into the <a href="#sample">sample story</a> and read all four
        scenes for free. The name stays in this browser tab.
      </>
    ),
  },
  {
    question: "Do I need to upload a photo?",
    answer:
      "No. You can describe your hero in words, from their favorite pajamas to the way their hair curls.",
  },
  {
    question: "Can friends, siblings, or pets join the story?",
    answer:
      "Yes. Up to four characters can share a story. Pick a hero, then invite friends, siblings, pets or even a favorite stuffed rabbit to join as heroes or companions.",
  },
  {
    question: "How does StoryBloom use AI?",
    answer:
      "Your descriptions and optional photos guide the illustrations. You can review the story before we illustrate it and request picture changes, like giving a character a blue scarf.",
  },
  {
    question: "How much does a book cost?",
    answer:
      `The personalized sample is free. A digital book costs ${usd(PRICING.generation)} and includes ${PRICING.includedRevisions} illustration revisions. Extra revisions are ${usd(PRICING.regeneration)} each. We estimate ${hardcoverEstimate} for the hardcover with the digital book included. Printing isn’t available yet. All prices are in US dollars.`,
  },
];

function Wordmark() {
  return (
    <Link className={styles.wordmark} href="/" aria-label="StoryBloom home">
      <Image alt="" src="/storybloom/bloom.svg" width={54} height={50} />
      StoryBloom
    </Link>
  );
}

function CreateLink() {
  return (
    <Link href="/book/new" className={styles.primary}>
      <DraftLabel>Create your book</DraftLabel>
      <svg
        aria-hidden="true"
        width="22"
        height="22"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="3.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M2.5 13q9-1.5 18-1.25M14 5l7 6.75L14 19" />
      </svg>
    </Link>
  );
}

function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="home-title">
      <div className={styles.pitch}>
        <h1 id="home-title">
          <span>
            Your child,
            <svg aria-hidden="true" className={styles.rays} viewBox="0 0 68 62" fill="currentColor">
              <path d="M4 29C4 19 6 1 12 1c8-1 3 17-4 29-2 4-4 3-4-1ZM21 37c3-9 22-29 27-24 6 5-15 21-24 27-4 2-5 0-3-3ZM33 52c11-6 34-10 34-4 1 7-23 9-34 8-4-1-3-3 0-4Z" />
            </svg>
          </span>{" "}
          <span>the hero of their</span>{" "}
          <span className={styles.accent}>
            own story.
            <svg
              aria-hidden="true"
              className={styles.underline}
              viewBox="0 0 380 28"
              preserveAspectRatio="none"
            >
              <path
                fill="currentColor"
                d="M3 21C61 4 166-3 257 2c57 2 94 8 117 15 6 2 6 5 1 5C260 8 112 11 6 27c-7 1-8-4-3-6Z"
              />
            </svg>
          </span>
        </h1>
        <p>
          Turn their name, favorite things, and wildest ideas into a beautifully illustrated storybook
          you can read together.
        </p>
        <div className={styles.actions}>
          <CreateLink />
          <a className={styles.secondary} href="#sample">
            <Image unoptimized src="/storybloom/sample-book.svg" alt="" width={80} height={76} />
            <span>Read a sample</span>
          </a>
        </div>
      </div>
      <div className={styles.heroArt}>
        <Image
          src="/storybloom/dragon-book.webp"
          width={1402}
          height={1122}
          sizes="(max-width: 760px) 96vw, (max-width: 1320px) 51vw, 700px"
          preload
          alt="A child in a red scarf rides a smiling turquoise dragon out of an open storybook, high above a castle."
        />
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className={styles.how} id="how-it-works" aria-labelledby="steps-title">
      <div className={styles.garden} aria-hidden="true">
        <Image src="/storybloom/poppies.webp" width={368} height={368} alt="" />
        <Image src="/storybloom/daisies.webp" width={368} height={368} alt="" />
        <svg viewBox="0 0 1440 68" preserveAspectRatio="none">
          <path
            fill="currentColor"
            d="M0 12Q95 6 192 32C329 69 393 4 535 26S716 60 868 26 1085 51 1227 30Q1370 8 1440 16V68H0Z"
          />
        </svg>
      </div>
      <h2 id="steps-title">
        How it works
        <svg aria-hidden="true" viewBox="0 0 48 48" fill="currentColor">
          <path d="M16 9c3 13 5 15 16 18-12 3-13 5-16 19C13 32 12 30 1 27 12 24 14 22 16 9ZM37 0c2 8 3 10 10 12-7 2-8 3-10 11-2-8-3-9-10-11 7-2 8-4 10-12Z" />
        </svg>
      </h2>
      <ol className={styles.steps}>
        {steps.map((step, i) => (
          <li key={step.image}>
            <Image
              src={`/storybloom/${step.image}.webp`}
              width={368}
              height={368}
              alt=""
              sizes="160px"
            />
            {i < steps.length - 1 && (
              <svg
                aria-hidden="true"
                viewBox="0 0 160 48"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
                <path strokeDasharray="5 8" d="M4 39Q80 -19 154 36" />
                <path d="M132 36q13-1 23 1l-7-19" strokeLinejoin="round" />
              </svg>
            )}
            <h3>
              <span aria-hidden="true">{i + 1}</span>
              {step.title}
            </h3>
            <p>{step.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function HomePage() {
  return (
    <div className={`${styles.home} ${fraunces.variable} ${nunito.variable}`}>
      <a className={styles.skip} href="#content">
        Skip to content
      </a>
      <header className={styles.header}>
        <Wordmark />
        <Navigation />
        <div className={styles.account}>
          <AccountLink />
          <CreateBookLink />
        </div>
      </header>

      <main id="content">
        <Hero />
        <HowItWorks />
        <SampleStory />
        <section className={styles.faq} id="faq" aria-labelledby="faq-title">
          <div>
            <h2 id="faq-title">
              Curious about
              <br /> StoryBloom?
            </h2>
            <CreateLink />
          </div>
          <div className={styles.questions}>
            {questions.map(({ question, answer }) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <Wordmark />
        <div>
          <Link href="/help">Help</Link>
          <Link href="/terms">Terms of service</Link>
          <Link href="/privacy">Privacy</Link>
          <a href="mailto:hello@storybloom.com">Contact</a>
        </div>
        <p>© {new Date().getFullYear()} StoryBloom</p>
      </footer>
    </div>
  );
}
