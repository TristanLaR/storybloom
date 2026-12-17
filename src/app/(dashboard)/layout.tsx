"use client";
import { useConvexAuth } from "convex/react";
import {
  BookLink,
  CreateBookLink,
  Footer,
  Loading,
  PageState,
  Wordmark,
} from "@/components/storybook/elements";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PendingCharacters } from "@/components/wizard/planner/collection";
import { OnboardingProvider, OnboardingModal } from "@/components/onboarding";
import { Garden } from "@/components/wizard/planner/garden";
import { Icon } from "@/components/wizard/planner/icons";
import s from "@/components/storybook/story.module.css";

function LibraryLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className={s.shell} data-editor={/^\/book\/[^/]+$/.test(path)}>
      <Garden />
      <header className={s.header}>
        <Wordmark />
        <nav className={s.nav} aria-label="Library">
          <Link href="/dashboard" aria-current={path === "/dashboard" ? "page" : undefined}>
            <Icon name="book" />
            My books
          </Link>
          <Link href="/characters" aria-current={path === "/characters" ? "page" : undefined}>
            <Icon name="heart" />
            Characters
          </Link>
          <Link href="/help" aria-current={path === "/help" ? "page" : undefined}>
            <Icon name="help" />
            Help
          </Link>
        </nav>
        <CreateBookLink />
      </header>
      <main className={s.main}>
        <PendingCharacters />
        {children}
      </main>
      <Footer />
      <OnboardingModal />
    </div>
  );
}

function GuestLibrary({
  offline = false,
  loading = false,
}: {
  offline?: boolean;
  loading?: boolean;
}) {
  return (
    <div className={s.shell}>
      <Garden />
      <header className={s.header}>
        <Wordmark />
        <CreateBookLink />
      </header>
      <main className={s.main}>
        {loading ? (
          <Loading>Opening your library…</Loading>
        ) : offline ? (
          <PageState title="Your library is offline">
            <p>Saved books are unavailable right now. You can still plan a story in this tab.</p>
            <BookLink>Start a book</BookLink>
          </PageState>
        ) : (
          <PageState title="A shelf of your own" art="dragon-book">
            <p>Sign in to see your books, meet your characters and keep working on your stories.</p>
            <BookLink href="/login">Sign in</BookLink>
            <Link href="/signup" className={s.link}>
              Create an account
            </Link>
          </PageState>
        )}
      </main>
      <Footer />
    </div>
  );
}
function PublicHelp({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.shell}>
      <Garden />
      <header className={s.header}>
        <Wordmark />
        <nav aria-label="Account" className={s.nav}>
          <Link href="/login">Sign in</Link>
          <Link href="/signup">Create an account</Link>
        </nav>
        <CreateBookLink />
      </header>
      <main className={s.main}>{children}</main>
      <Footer />
    </div>
  );
}

function AccountLibrary({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const path = usePathname();
  if (!isAuthenticated && path === "/help") return <PublicHelp>{children}</PublicHelp>;
  if (!isAuthenticated) return <GuestLibrary loading={isLoading} />;
  return (
    <OnboardingProvider>
      <LibraryLayout>{children}</LibraryLayout>
    </OnboardingProvider>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (
    path === "/book/new" ||
    path === "/book/new/editor" ||
    /^\/book\/[^/]+\/generating$/.test(path)
  )
    return children;
  if (!process.env.NEXT_PUBLIC_CONVEX_URL)
    return path === "/help" ? <PublicHelp>{children}</PublicHelp> : <GuestLibrary offline />;
  return <AccountLibrary>{children}</AccountLibrary>;
}
