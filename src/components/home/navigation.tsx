"use client";

import Link from "next/link";
import { useConvexAuth } from "convex/react";
import { CreateBookLink } from "@/components/storybook/elements";
import { useRef, useState } from "react";
import styles from "./home.module.css";

export function Navigation() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <nav
      aria-label="Main"
      className={styles.navigation}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={toggle}
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="home-links"
        className={styles.toggle}
        onClick={() => setOpen(!open)}
      >
        <svg
          aria-hidden="true"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <path d={open ? "M5 5l14 14M5 19 19 5" : "M3 6h18M3 12h18M3 18h18"} />
        </svg>
      </button>
      <div className={styles.links} id="home-links" data-open={open}>
        <a href="#how-it-works" onClick={() => setOpen(false)}>
          How it works
        </a>
        <a href="#sample" onClick={() => setOpen(false)}>
          Sample story
        </a>
        <a href="#faq" onClick={() => setOpen(false)}>
          FAQs
        </a>
        <CreateBookLink className={styles.mobileCreate} />
      </div>
    </nav>
  );
}

export function AccountLink() {
  return process.env.NEXT_PUBLIC_CONVEX_URL ? <SessionLink /> : <Link href="/login">Sign in</Link>;
}

function SessionLink() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  if (isLoading)
    return <span className={styles.pendingLink} aria-label="Checking account" role="status" />;
  return isAuthenticated ? (
    <Link href="/dashboard">My books</Link>
  ) : (
    <Link href="/login">Sign in</Link>
  );
}
