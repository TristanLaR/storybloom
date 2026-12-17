import Link from "next/link";
import { Heading } from "@/components/storybook/elements";
import { PRICING, usd } from "../../../../convex/lib/pricing";
import { Demo } from "./demo";
import s from "@/components/storybook/story.module.css";
import h from "./help.module.css";

export const metadata = { title: "Help | StoryBloom" };

const questions = [
  [
    "Who can be a character?",
    "Your child, a grandparent, a pet, a well-loved stuffed toy or someone you’ve imagined. Save them once and pick their role for each book. Your first character leads the story. Up to three others can join as heroes or companions.",
  ],
  [
    "How do I use a character I’ve saved?",
    "Sign in and start a book. On the Characters step, pick a name under My characters. We fill the first available spot with their details and photos. Changes you make in the wizard stay in that book.",
  ],
  [
    "Will my new characters be saved?",
    "When you continue from Characters, we save new characters and photos to your account unless you uncheck the save option. If you’re a guest, we keep the details in this tab for when you sign in. To keep the photos too, leave the wizard open and sign in or create an account in a second tab.",
  ],
  [
    "Do I need a photo?",
    "A written description works too. If you use photos, choose up to five clear pictures of that character from different angles, with a front view as the main one. In a shared photo, tell us which subject to draw, such as “the pink stuffed bunny in the child’s arms.” A book can include up to 14 photos across the cast and story details. Upload or paste JPG, PNG or WebP files up to 2 MB each.",
  ],
  [
    "How do portraits work?",
    "Add photos or describe a character’s appearance in My characters and we’ll paint a watercolor portrait. In the book wizard, you can request a portrait or wait and choose Paint portrait later. Tap a card in My characters to see all the details and available options. Editing details keeps the portrait. Each book can still have its own art style.",
  ],
  [
    "Can I try a book before I pay?",
    `Yes. Preview the cover for free or use sample art. A 24-page digital book costs ${usd(PRICING.generation)} USD. You can edit the story before you approve the illustrations.`,
  ],
  [
    "Can I change a picture?",
    `Describe the change you want, such as a blue scarf or a bigger moon. The digital book includes ${PRICING.includedRevisions} illustration revisions. Each extra revision costs ${usd(PRICING.regeneration)} USD.`,
  ],
  [
    "Where is my unfinished story?",
    "When signed in, open My books and choose Resume draft. Creation history keeps earlier images and stories. Guest drafts stay in this tab until you close it, space permitting. Save characters to keep their reference photos. Other reference photos disappear when you leave or refresh.",
  ],
  [
    "How do I remove a saved photo?",
    "Before saving, use the × on a photo to remove it. Once saved, Edit details changes only the text. To remove the photos and portrait, delete the character in My characters. Books already saved keep their own copies.",
  ],
];

export default function HelpPage() {
  return (
    <>
      <Heading intro="Watch a quick example or find an answer below.">How can we help?</Heading>
      <div className={h.guides}>
        <article className={s.paper}>
          <Demo name="character" label="Add a character" />
          <h2 className={s.title}>Add a character</h2>
          <p>
            Choose Add photos or paste a picture. Tap the clearest photo to make it the main one.
            Want a different outfit? Put it in Illustration details, then choose Add character.
          </p>
          <Link href="/characters" className={s.link}>
            Go to my characters →
          </Link>
        </article>
        <article className={s.paper}>
          <Demo name="book" label="Start a book" />
          <h2 className={s.title}>Start a book</h2>
          <p>
            Mix story types, invite your cast and pick a setting. Choose the mood and art style,
            then preview your cover.
          </p>
          <Link href="/book/new" className={s.link}>
            Create a book →
          </Link>
        </article>
      </div>
      <section className={h.faq}>
        <h2 className={s.title}>Frequently asked questions</h2>
        {questions.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
        <details>
          <summary>Can I preview a printed book?</summary>
          <p>
            Open a book in your library and choose Hardcover preview. Printing and checkout are
            closed.
            {process.env.NODE_ENV === "development" && (
              <>
                {" "}
                <Link href="/book/sample/order" className={s.link}>
                  Try the Lulu sandbox with a sample book
                </Link>
                .
              </>
            )}
          </p>
        </details>
        <p>
          Still need a hand?{" "}
          <a href="mailto:hello@storybloom.com" className={s.link}>
            Email StoryBloom
          </a>
        </p>
      </section>
    </>
  );
}
