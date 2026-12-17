import { bookCredit } from "../../../../convex/lib/bookLayout";
import Image from "next/image";
import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { fraunces } from "@/components/home/fonts";
import { Icon, Sparkles } from "./icons";
import { Garden } from "./garden";
import p from "./planner.module.css";
import s from "./studio.module.css";

type Stage = "Checkout" | "Story" | "Illustrations";

export function BookWorkspace({
  stage,
  title,
  description,
  actions,
  children,
  onHome,
  skipCheckout,
}: {
  stage?: Stage;
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  onHome?: () => void;
  skipCheckout?: boolean;
}) {
  const steps = skipCheckout
    ? ["Cover", "Story", "Illustrations"]
    : ["Cover", "Checkout", "Story", "Illustrations"];
  return (
    <div className={fraunces.variable}>
      <div className={p.planner + " " + s.studio}>
        <Garden />
        <header className={s.header}>
          <Link
            className={p.logo}
            prefetch={false}
            href="/"
            onClick={
              onHome
                ? (e) => {
                    e.preventDefault();
                    onHome();
                  }
                : undefined
            }
          >
            <Image unoptimized width={50} height={48} src="/storybloom/bloom.svg" alt="" />
            StoryBloom
          </Link>
          {stage && (
            <ol className={s.steps} aria-label="Book progress">
              {steps.map((name, i) => {
                const complete = i < steps.indexOf(stage);
                return (
                  <li
                    key={name}
                    aria-current={name === stage ? "step" : undefined}
                    data-done={complete}
                  >
                    <span>{complete ? <Icon name="check" size={15} /> : i + 1}</span>
                    {name}
                  </li>
                );
              })}
            </ol>
          )}
          <div className={s.actions}>
            {actions ?? (
              <Link className={p.exit} href="/dashboard">
                <Icon name="book" size={18} /> My books
              </Link>
            )}
          </div>
        </header>
        <main className={s.main}>
          <div className={p.intro + " " + s.intro}>
            <h1>
              <Sparkles />
              <span>{title}</span>
              <Sparkles />
            </h1>
            {description && <p>{description}</p>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

export type CoverProps = { title: string; cover?: string; byline?: string };

export function BookCover({ title, cover, byline }: CoverProps) {
  return (
    <span className={s.book}>
      {cover && <Image src={cover} unoptimized width={768} height={768} alt="" />}
      <span data-long={title.length > 38} className={s.bookTitle}>
        {title}
      </span>
      {byline && <span className={s.byline}>{byline}</span>}
    </span>
  );
}

export function DedicationPage({ note }: { note: string }) {
  return (
    <div className={s.dedicationPage}>
      <div data-long={note.length > 120}>{note.trim()}</div>
      <small>
        <Image unoptimized src="/storybloom/bloom.svg" width={26} height={24} alt="" />
        {bookCredit}
      </small>
    </div>
  );
}

export function CoverPreview(props: CoverProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className={s.cover}
        aria-label="View cover"
        onClick={() => dialog.current?.showModal()}
      >
        <BookCover {...props} />
        <span className={s.zoom}>
          <Icon name="zoom" size={19} />
        </span>
      </button>
      <dialog
        ref={dialog}
        className={s.zoomDialog}
        aria-label="Cover preview"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <button
          className={s.closeCover}
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label="Close cover"
        >
          <Icon name="close" />
        </button>
        <BookCover {...props} />
      </dialog>
    </>
  );
}
