import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { DraftLabel } from "@/components/storybook/draft-label";
import { Icon, Sparkles } from "@/components/wizard/planner/icons";
import s from "./story.module.css";

export function Wordmark() {
  return (
    <Link href="/" aria-label="StoryBloom home" className={s.brand}>
      <Image src="/storybloom/bloom.svg" alt="" width={50} height={48} unoptimized />
      StoryBloom
    </Link>
  );
}

export function CreateBookLink({ className = "" }: { className?: string }) {
  return (
    <Link href="/book/new" className={`${s.createBook} ${className}`}>
      <Sparkles />
      <DraftLabel>Create a book</DraftLabel>
    </Link>
  );
}

export function AddCharacterButton({
  onClick,
  disabled,
  id,
}: {
  onClick: () => void;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <button
      id={id}
      className={s.button + " " + s.invite}
      type="button"
      onClick={onClick}
      disabled={disabled}
    >
      <Image src="/storybloom/wizard/cast.webp" unoptimized alt="" width={660} height={220} />
      <Icon name="plus" size={20} /> Add a character
    </button>
  );
}

export function Heading({ children, intro }: { children: ReactNode; intro?: ReactNode }) {
  return (
    <div className={s.heading}>
      <h1>
        <Sparkles />
        <span>{children}</span>
        <Sparkles />
      </h1>
      {intro && <p>{intro}</p>}
    </div>
  );
}

export function PageState({
  title,
  children,
  art = "hardcover",
}: {
  title: string;
  children?: ReactNode;
  art?: string;
}) {
  return (
    <div className={s.state}>
      <Image src={"/storybloom/" + art + ".webp"} width={184} height={184} alt="" unoptimized />
      <Heading>{title}</Heading>
      {children}
    </div>
  );
}

export function Loading({ children }: { children: ReactNode }) {
  return (
    <div className={s.loading} role="status">
      <span />
      {children}
    </div>
  );
}

export function BookLink({ children, href = "/book/new" }: { children: ReactNode; href?: string }) {
  return (
    <Link href={href} className={s.button}>
      {children} <Icon name="next" size={20} />
    </Link>
  );
}

export function Footer({ children }: { children?: ReactNode }) {
  return (
    <footer className={s.footer}>
      <span>© {new Date().getFullYear()} StoryBloom</span>
      <div>
        {children}
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        <a href="mailto:hello@storybloom.com">Contact</a>
      </div>
    </footer>
  );
}
