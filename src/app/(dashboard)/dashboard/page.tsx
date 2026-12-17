"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTabItem } from "@/components/storybook/draft-label";
import {
  activeDraft,
  otherDrafts,
  otherDraftsKey,
  switchDraft,
} from "@/components/storybook/tab-drafts";
import { draftKey, genreNames, steps, type Plan } from "@/components/wizard/planner/plan";
import Image from "next/image";
import { useQuery, useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../../convex/_generated/api";
import { Icon } from "@/components/wizard/planner/icons";
import { BookCover } from "@/components/wizard/planner/book-workspace";
import { BookLink, Heading, Loading } from "@/components/storybook/elements";
import { CreationHistory } from "@/components/storybook/creation-history";
import { RemoveDialog } from "@/components/storybook/dialog";
import { shelfEntry } from "@/components/storybook/shelf";
import s from "@/components/storybook/story.module.css";
import l from "@/components/storybook/library.module.css";

type Draft = FunctionReturnType<typeof api.drafts.list>[number];
type Book = FunctionReturnType<typeof api.books.queries.listUserBooks>[number];

const filters = { all: "All books", draft: "In progress", finalized: "Ready" };
const sorts = { newest: "Recently updated", oldest: "Oldest first", title: "Title A–Z" };

function draftName(plan: Plan) {
  const name = plan.cast[0].name.trim();
  return (
    plan.title.trim() ||
    (name && name + "’s story") ||
    genreNames(plan).filter(Boolean).join(" + ") ||
    "Untitled story"
  );
}

function BookCard({
  book,
  duplicate,
  remove,
  busy,
}: {
  book: Book;
  duplicate: () => void;
  remove: () => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const creating = book.status === "generating";
  const { href, label, ready } = shelfEntry(book);
  return (
    <article className={l.item}>
      <Link href={href} className={l.openBook}>
        <div aria-hidden="true" className={l.binding}>
          <BookCover
            title={book.title}
            cover={book.coverUrl ?? undefined}
            byline={book.coverByline ?? (book.authorName ? "By " + book.authorName : undefined)}
          />
        </div>
        <div className={l.bookName}>
          <h2>{book.title}</h2>
          {book.authorName && <p>By {book.authorName}</p>}
        </div>
        <div className={l.info}>
          <span data-status={ready ? "finalized" : book.status}>{label}</span>
          <time dateTime={new Date(book.updatedAt).toISOString()}>
            {new Date(book.updatedAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </time>
        </div>
      </Link>
      <div
        className={l.menu}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            toggle.current?.focus();
          }
        }}
      >
        <button
          ref={toggle}
          type="button"
          aria-label={"Actions for " + book.title}
          aria-expanded={open}
          disabled={busy}
          onClick={() => setOpen(!open)}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="4" cy="12" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="20" cy="12" r="2" />
          </svg>
        </button>
        {open && (
          <div>
            <Link href={href}>
              {creating ? "See progress" : book.status === "setup" ? "Continue" : "Open book"}
            </Link>
            <button
              onClick={() => {
                setOpen(false);
                duplicate();
              }}
            >
              Duplicate
            </button>
            <button
              onClick={() => {
                setOpen(false);
                toggle.current?.focus();
                remove();
              }}
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const local = activeDraft(useTabItem(draftKey));
  const current = local?.plan.account ? undefined : local;
  const drafts = useQuery(api.drafts.list);
  const removeDraft = useMutation(api.drafts.remove);
  const [removing, setRemoving] = useState<Draft>();
  const others = otherDrafts(useTabItem(otherDraftsKey));
  const books = useQuery(api.books.queries.listUserBooks);
  const characters = useQuery(
    api.characters.queries.getUserCharacterTemplates,
    books?.length === 0 ? {} : "skip",
  );
  const remove = useMutation(api.books.mutations.deleteBook);
  const duplicate = useMutation(api.books.mutations.duplicateBook);
  const [filter, setFilter] = useState<keyof typeof filters>("all");
  const [sort, setSort] = useState<keyof typeof sorts>("newest");
  const [deleting, setDeleting] = useState<Book>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function startStory(selected?: string) {
    try {
      switchDraft(sessionStorage, selected);
      router.push("/book/new");
    } catch {
      setError("We couldn’t switch stories in this tab. Your draft is still saved.");
    }
  }

  const savedDrafts = others.length > 0 && (
    <details className={l.drafts}>
      <summary>
        {current ? "Other drafts" : "Drafts"} in this tab ({others.length})
      </summary>
      {others.map(({ raw, plan, step }, index) => (
        <button type="button" key={index} onClick={() => startStory(raw)}>
          <strong>{draftName(plan)}</strong>
          <span>
            {steps[step] ?? "Story editor"} <Icon name="next" size={17} />
          </span>
        </button>
      ))}
    </details>
  );
  async function change(book: Book, action: "duplicate" | "delete") {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (action === "delete") {
        await remove({ bookId: book._id });
        setDeleting(undefined);
        setNotice("Book deleted.");
      } else {
        await duplicate({ bookId: book._id });
        setFilter("all");
        setSort("newest");
        setNotice("A copy is on your shelf.");
      }
    } catch {
      setError("We couldn’t " + action + " this book. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  if (!books || !drafts) return <Loading>Opening your bookshelf…</Loading>;
  if (!books.length && !drafts.length)
    return (
      <div className={l.first}>
        <div>
          <Heading>My books</Heading>
          {current ? (
            <p>
              Pick up where you left off with <strong>{draftName(current.plan)}</strong>, or start a
              new adventure and keep this draft in this tab.
            </p>
          ) : characters?.length ? (
            <p>
              Where will <strong>{characters[0].name}</strong> go first? Pick a familiar face on the
              Characters step and see your hero on a free cover.
            </p>
          ) : (
            <p>
              Your first story starts with a name. Choose a world to explore and see your little
              hero on a free cover.
            </p>
          )}
          <BookLink>{current ? "Resume draft" : "Create my first book"}</BookLink>
          {current ? (
            <button type="button" className={l.startFresh} onClick={() => startStory()}>
              <Icon name="plus" size={18} /> Start a new story
            </button>
          ) : (
            <Link href="/#sample" className={s.link}>
              Read a sample story
            </Link>
          )}
          <div className={l.history}>
            <CreationHistory />
          </div>
          {savedDrafts}
          {error && (
            <p role="alert" className={l.error}>
              {error}
            </p>
          )}
        </div>
        <Image
          alt="A child riding a dragon out of a storybook"
          unoptimized
          width={701}
          height={561}
          src="/storybloom/dragon-book.webp"
          priority
        />
      </div>
    );
  const shown = [...books, ...drafts]
    .filter((book) => {
      if ("key" in book) return filter !== "finalized";
      const { ready } = shelfEntry(book);
      return filter === "all" || (filter === "finalized" ? ready : !ready);
    })
    .sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title)
        : sort === "oldest"
          ? a.updatedAt - b.updatedAt
          : b.updatedAt - a.updatedAt,
    );
  return (
    <>
      <Heading>My books</Heading>
      <div className={l.history}>
        <CreationHistory />
      </div>
      {savedDrafts}
      <div className={l.toolbar}>
        <div className={l.tabs} role="group" aria-label="Filter books">
          {(Object.keys(filters) as (keyof typeof filters)[]).map((key) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {filters[key]}
            </button>
          ))}
        </div>
        <div className={l.sort}>
          <span aria-live="polite">
            {shown.length} {shown.length === 1 ? "book" : "books"}
          </span>
          <select
            aria-label="Sort books"
            value={sort}
            onChange={(e) => setSort(e.target.value as keyof typeof sorts)}
          >
            {Object.entries(sorts).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      {notice && (
        <p role="status" className={l.notice}>
          {notice}
        </p>
      )}
      {error && !removing && !deleting && (
        <p role="alert" className={l.error}>
          {error}
        </p>
      )}
      {shown.length ? (
        <div className={l.shelf}>
          {shown.map((book) =>
            "key" in book ? (
              <article className={l.item} key={book.key}>
                <Link href={"/book/new?draft=" + book.key} className={l.openBook}>
                  <div aria-hidden="true" className={l.binding}>
                    <BookCover
                      title={book.title}
                      cover={book.coverUrl ?? undefined}
                      byline={
                        book.author
                          ? "By " + book.author
                          : book.hero
                            ? "For " + book.hero
                            : undefined
                      }
                    />
                  </div>
                  <div className={l.bookName}>
                    <h2>{book.title}</h2>
                    <p>{book.stage}</p>
                  </div>
                  <div className={l.info}>
                    <span data-status="draft">Resume draft</span>
                    <time dateTime={new Date(book.updatedAt).toISOString()}>
                      {new Date(book.updatedAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </time>
                  </div>
                </Link>
                <div className={l.menu}>
                  <button
                    type="button"
                    aria-label={"Delete draft " + book.title}
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setRemoving(book);
                    }}
                  >
                    <Icon name="close" size={17} />
                  </button>
                </div>
              </article>
            ) : (
              <BookCard
                key={book._id}
                book={book}
                busy={busy}
                duplicate={() => change(book, "duplicate")}
                remove={() => {
                  setError("");
                  setDeleting(book);
                }}
              />
            ),
          )}
          <button type="button" className={l.new} onClick={() => startStory()}>
            <Image src="/storybloom/palette.webp" width={122} height={122} alt="" unoptimized />
            <span>
              <Icon name="plus" size={19} />
              New book
            </span>
          </button>
        </div>
      ) : (
        <div className={l.noMatch}>
          <p>
            {filter === "finalized"
              ? "Your finished books will appear here."
              : "You have no books in progress."}
          </p>
          <button className={s.link} onClick={() => setFilter("all")}>
            Show all books
          </button>
        </div>
      )}
      {removing && (
        <RemoveDialog
          kind="draft"
          name={removing.title}
          error={error}
          busy={busy}
          onCancel={() => {
            setRemoving(undefined);
            setError("");
          }}
          onConfirm={async () => {
            setBusy(true);
            setError("");
            try {
              await removeDraft({ key: removing.key });
              if (local?.plan.account?.key === removing.key) sessionStorage.removeItem(draftKey);
              setRemoving(undefined);
              setNotice("Draft deleted.");
            } catch {
              setError("We couldn’t delete the draft. Please try again.");
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
      {deleting && (
        <RemoveDialog
          kind="book"
          name={deleting.title}
          error={error}
          busy={busy}
          onCancel={() => {
            setDeleting(undefined);
            setError("");
          }}
          onConfirm={() => change(deleting, "delete")}
        />
      )}
    </>
  );
}
