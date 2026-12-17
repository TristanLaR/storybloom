"use client";

import { use, useState, useCallback, useEffect, useRef } from "react";
import { BookCover, DedicationPage } from "@/components/wizard/planner/book-workspace";
import { Icon } from "@/components/wizard/planner/icons";
import { BookLink, Loading, PageState } from "@/components/storybook/elements";
import s from "@/components/storybook/story.module.css";
import e from "@/components/editor/editor.module.css";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { InlineTextEditor, FONT_SIZES, MAX_CHARACTERS } from "@/components/editor/InlineTextEditor";
import { useQuery, useAction, useMutation } from "convex/react";
import { isTextPage, pageTextLimit } from "../../../../../convex/lib/bookLayout";
import { api } from "../../../../../convex/_generated/api";
import type { Doc, Id } from "../../../../../convex/_generated/dataModel";
import { IllustrationTools } from "@/components/editor/IllustrationTools";
import { Artwork, type Access, type BookPage } from "@/components/editor/Artwork";
import Link from "next/link";
import { PageThumbnailGrid } from "@/components/editor/DraggableThumbnail";

import { SaveStatusIndicator } from "@/components/editor/SaveStatusIndicator";

type Book = Doc<"books">;
type TextDraft = Pick<BookPage, "_id" | "textContent" | "textPosition" | "fontSize">;

// Zero-based index 0 is the title. Pages 2–3, 4–5, etc. face each other.
function spreadStart(index: number) {
  return index === 0 ? 0 : index - ((index + 1) % 2);
}

function PagePreview({
  page,
  pictureAndText,
  showMargins,
  onTextChange,
  onPositionChange,
  onFontSizeChange,
  onSave,
  editable = true,
}: {
  page: BookPage;
  pictureAndText?: boolean;
  showMargins: boolean;
  onTextChange?: (text: string) => void;
  onPositionChange?: (position: "top" | "middle" | "bottom") => void;
  onFontSizeChange?: (size: number) => void;
  onSave?: () => void;
  editable?: boolean;
}) {
  const wordsOnly = isTextPage(page, pictureAndText);
  const size = page.fontSize ?? (wordsOnly ? (page.pageType === "title" ? 24 : 18) : 14);
  return (
    <div className={e.page}>
      {/* Background/Image */}
      {wordsOnly ? (
        <div className="absolute inset-0 bg-[#fffbef]" />
      ) : (
        <div className="absolute inset-0 bg-[#f6efdd]">
          {page.imageUrl ? (
            <Artwork {...page} />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-300">
              <svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1}
                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
            </div>
          )}
        </div>
      )}

      {/* The facing-page layout uses the side panel to keep the spread unobstructed. */}
      {!pictureAndText && editable && onTextChange && onPositionChange ? (
        <InlineTextEditor
          value={page.textContent}
          textPosition={page.textPosition}
          fontSize={page.fontSize || 14}
          onChange={onTextChange}
          onPositionChange={onPositionChange}
          onFontSizeChange={onFontSizeChange}
          onBlur={onSave}
        />
      ) : (
        page.textContent && (
          /* Static Text Display */
          <div
            className={cn(
              "absolute left-0 right-0 p-[4cqw] text-center",
              page.textPosition === "top" && "top-0",
              page.textPosition === "middle" && "top-1/2 -translate-y-1/2",
              page.textPosition === "bottom" && "bottom-0",
            )}
          >
            <div
              className={
                wordsOnly
                  ? e.prose
                  : "bg-white/80 backdrop-blur-sm rounded-lg p-[3cqw] max-w-xs mx-auto"
              }
            >
              <p
                className="text-ink whitespace-pre-line font-display break-words"
                style={{
                  fontSize: wordsOnly
                    ? size / 5 + "cqw"
                    : "min(" + size + "px, " + size / 2.6 + "cqw)",
                }}
              >
                {page.textContent}
              </p>
            </div>
          </div>
        )
      )}

      {/* Bleed/Safety Margins */}
      {showMargins && (
        <>
          {/* Bleed margin (outer) - red */}
          <div className="absolute inset-0 border-4 border-red-500/30 pointer-events-none" />
          {/* Safety margin (inner) - green */}
          <div className="absolute inset-4 border-2 border-green-500/30 border-dashed pointer-events-none" />
          <div className="absolute top-2 right-2 text-xs bg-black/50 text-white px-2 py-1 rounded">
            <span className="text-red-400">Bleed</span> /{" "}
            <span className="text-green-400">Safe</span>
          </div>
        </>
      )}
    </div>
  );
}

function SpreadPreview({
  leftPage,
  rightPage,
  showMargins,
  paired,
  pictureAndText,
  selected,
  onSelect,
}: {
  leftPage: BookPage;
  rightPage: BookPage;
  showMargins: boolean;
  paired: boolean;
  pictureAndText?: boolean;
  selected: BookPage;
  onSelect: (side: number) => void;
}) {
  return (
    <div
      className={cn(
        e.spread,
        paired
          ? "overflow-hidden rounded-lg shadow-lg [&>div>div]:rounded-none [&>div>div]:shadow-none"
          : "gap-2",
      )}
    >
      {[leftPage, rightPage].map((page, side) => (
        <div key={page._id} className="relative min-w-0 flex-1 [container-type:inline-size]">
          <PagePreview page={page} pictureAndText={pictureAndText} showMargins={showMargins} />
          <button
            type="button"
            aria-label={`Select page ${page.pageNumber} for editing`}
            aria-pressed={selected._id === page._id}
            className={e.half}
            onClick={() => onSelect(side)}
          />
        </div>
      ))}
    </div>
  );
}

export default function BookEditorPage({ params }: { params: Promise<{ bookId: string }> }) {
  const bookId = use(params).bookId as Id<"books">;
  const book = useQuery(api.books.queries.getBook, { bookId });
  const pages = useQuery(api.pages.queries.getBookPagesWithImages, { bookId });
  const access = useQuery(api.books.queries.illustrationStatus, { bookId });
  if (book === undefined || !pages || access === undefined)
    return <Loading>Opening your book…</Loading>;
  if (!book || !access)
    return (
      <PageState title="This book isn’t available">
        <BookLink href="/dashboard">Back to my books</BookLink>
      </PageState>
    );
  if (!pages.length || book.status === "generating" || (access.size && !access.ready)) {
    return (
      <PageState title={book.title}>
        <BookLink href={"/book/" + bookId + "/generating"}>
          {book.awaitingApproval ? "Review your story" : "Continue creating"}
        </BookLink>
      </PageState>
    );
  }
  return <BookEditor key={bookId} book={book} livePages={pages} access={access} />;
}

function BookEditor({
  book,
  livePages,
  access,
}: {
  book: Book;
  livePages: BookPage[];
  access: Access;
}) {
  const bookId = book._id;
  const updateText = useMutation(api.pages.mutations.updatePageText);
  const reorderPages = useMutation(api.pages.mutations.reorderPages);
  const createPdf = useAction(api.pdf.actions.generateInteriorPdf);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<Record<string, TextDraft>>({});
  const [saveStatus, setSaveStatus] = useState<"idle" | "pending" | "saving" | "saved" | "error">(
    "idle",
  );
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const pending = useRef<Record<string, TextDraft>>({});
  const pages = livePages.map((p) => ({ ...p, ...drafts[p._id] }));

  const [selectedPageIndex, setSelectedPageIndex] = useState(0);
  const [viewMode, setViewMode] = useState<"single" | "spread">(
    book.pictureAndText ? "spread" : "single",
  );
  const [showMargins, setShowMargins] = useState(false);
  const [selectedTool, setTool] = useState<"words" | "pictures">("words");
  const [showThumbnails, setShowThumbnails] = useState(true);

  const selectedPage = pages[selectedPageIndex] ?? pages[0];
  const paired = !!book.pairedSpreads;
  const wordsOnly = isTextPage(selectedPage, book.pictureAndText);
  const tool = book.pictureAndText ? (wordsOnly ? "words" : "pictures") : selectedTool;
  const front = book.pictureAndText && selectedPage.pageType === "title";
  const dedication = selectedPage.pageType === "dedication";
  const limit = wordsOnly ? pageTextLimit(selectedPage.pageNumber) : MAX_CHARACTERS;
  const spread = viewMode === "spread";
  const start = spread && paired ? spreadStart(selectedPageIndex) : selectedPageIndex;
  const twoPages =
    spread && (!paired || pages[start]?.pageType === "story") && start + 1 < pages.length;

  // Track edits by page so changing pages during the debounce never loses text.
  const manualSave = useCallback(async () => {
    const changed = Object.values(pending.current);
    if (!changed.length) return true;
    setSaveStatus("saving");
    try {
      await Promise.all(
        changed.map(({ _id, ...fields }) => updateText({ pageId: _id, ...fields })),
      );
      const rest = { ...pending.current };
      for (const draft of changed) {
        if (rest[draft._id] === draft) delete rest[draft._id];
      }
      pending.current = rest;
      setDrafts(rest);
      setLastSaved(new Date());
      setSaveStatus(Object.keys(rest).length ? "pending" : "saved");
      return !Object.keys(rest).length;
    } catch {
      setSaveStatus("error");
      return false;
    }
  }, [updateText]);

  useEffect(() => {
    if (saveStatus !== "pending") return;
    const timer = setTimeout(manualSave, 900);
    return () => clearTimeout(timer);
  }, [drafts, saveStatus, manualSave]);

  useEffect(
    () => () => {
      void manualSave();
    },
    [manualSave],
  );

  function updatePage(fields: Partial<TextDraft>) {
    const { _id, textContent, textPosition, fontSize } = selectedPage;
    const previous = pending.current[_id] ?? { _id, textContent, textPosition, fontSize };
    pending.current = { ...pending.current, [_id]: { ...previous, ...fields } };
    setDrafts(pending.current);
    setSaveStatus("pending");
  }
  const handleTextChange = (textContent: string) => updatePage({ textContent });
  const handlePositionChange = (textPosition: BookPage["textPosition"]) =>
    updatePage({ textPosition });
  const handleFontSizeChange = (fontSize: number) => updatePage({ fontSize });

  async function handleReorder(from: number, to: number) {
    if (pages[from].pageType !== "story" || pages[to].pageType !== "story") return;
    const pageIds = pages.map((p) => p._id);
    if (paired) {
      if (spreadStart(from) === spreadStart(to)) return;
      pageIds.splice(spreadStart(to), 0, ...pageIds.splice(spreadStart(from), 2));
    } else {
      pageIds.splice(to, 0, ...pageIds.splice(from, 1));
    }
    setError("");
    try {
      await reorderPages({ bookId, pageIds });
      setSelectedPageIndex(pageIds.indexOf(selectedPage._id));
    } catch {
      setError("Couldn’t reorder the pages. Please try again.");
    }
  }

  async function downloadPdf() {
    setExporting(true);
    setError("");
    try {
      if (!(await manualSave())) throw new Error();
      const { url } = await createPdf({ bookId, digital: true });
      if (!url) throw new Error();
      window.location.assign(url);
    } catch {
      setError("Couldn’t export your book. Check that your changes are saved and try again.");
    } finally {
      setExporting(false);
    }
  }

  function turnTo(index: number) {
    // Keep the same side selected through a page turn, defaulting to the words.
    const right = wordsOnly && spread && pages[index]?.pageType === "story";
    setSelectedPageIndex(right ? index + 1 : index);
  }
  const handlePrevPage = () => turnTo(Math.max(0, start - (spread ? 2 : 1)));
  const next = start + (twoPages ? 2 : 1);
  const handleNextPage = () => turnTo(Math.min(pages.length - 1, next));
  const canGoPrev = start > 0;
  const canGoNext = next < pages.length;
  const review = Object.keys(drafts).length ? undefined : book.artReview;

  return (
    <div className={e.editor}>
      <div className={e.bookBar}>
        <div>
          <h1 className={s.title}>{book.title}</h1>
          <div className={e.byline}>
            {book.authorName && <span>By {book.authorName}</span>}
            <span>{pages.length} pages</span>
            <SaveStatusIndicator
              status={saveStatus}
              lastSaved={lastSaved}
              error={saveStatus === "error" ? new Error("Couldn’t save your changes.") : null}
              onRetry={manualSave}
            />
          </div>
        </div>
        <div className={e.actions}>
          <Button
            variant="outline"
            size="sm"
            onClick={manualSave}
            disabled={saveStatus === "saving" || saveStatus === "idle" || saveStatus === "saved"}
          >
            <Icon name="save" size={17} />
            {saveStatus === "saving" ? "Saving…" : "Save"}
          </Button>
          <Button
            onClick={downloadPdf}
            isLoading={exporting}
            disabled={
              saveStatus === "saving" ||
              access.job?.status === "pending" ||
              access.job?.status === "in_progress"
            }
          >
            <Icon name="book" size={19} />
            Open PDF
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="notice notice-error">
          {error}
        </p>
      )}
      {review && (
        <div className={e.review} role="status">
          {review.status === "unavailable" ? (
            <p>We couldn’t check the illustrations. Your book is ready to read.</p>
          ) : review.status !== "checked" ? (
            <p>
              <Icon name="search" size={18} /> Checking how the pictures and words fit together…
            </p>
          ) : review.issues.length === 0 ? (
            <p>
              <Icon name="check" size={18} /> We found no continuity issues across the 11 scenes.
            </p>
          ) : (
            <details>
              <summary>
                {review.issues.length === 1
                  ? "One scene to check"
                  : review.issues.length + " scenes to check"}
              </summary>
              <ul>
                {review.issues.map(({ sceneNumber, issue }) => (
                  <li key={sceneNumber}>
                    <button
                      type="button"
                      className={s.link}
                      onClick={() => {
                        setViewMode("spread");
                        setSelectedPageIndex(sceneNumber * 2 - 1);
                        setTool("pictures");
                      }}
                    >
                      Pages {sceneNumber * 2}–{sceneNumber * 2 + 1}
                    </button>{" "}
                    {issue}
                  </li>
                ))}
              </ul>
              <p>These suggestions are optional. Opening a page won’t use a revision.</p>
            </details>
          )}
        </div>
      )}
      <div className={e.workspace}>
        <section className={s.paper + " " + e.canvas} aria-label="Page preview">
          <div className={e.controls}>
            <div className={e.modes} role="group" aria-label="Book view">
              <button aria-pressed={!spread} onClick={() => setViewMode("single")}>
                Single page
              </button>
              <button aria-pressed={spread} onClick={() => setViewMode("spread")}>
                <Icon name="book" size={17} />
                Spread
              </button>
            </div>
            <button
              hidden={!!(front || dedication)}
              className={e.guides}
              aria-pressed={showMargins}
              onClick={() => setShowMargins(!showMargins)}
            >
              <span>{showMargins && <Icon name="check" size={14} />}</span>Margins
            </button>
          </div>
          <div className={e.stage}>
            {front ? (
              <div className={e.page}>
                <BookCover
                  title={book.title}
                  byline={book.coverByline}
                  cover={access.coverUrl ?? undefined}
                />
              </div>
            ) : dedication ? (
              <div className={e.page}>
                <DedicationPage note={selectedPage.textContent} />
              </div>
            ) : twoPages ? (
              <SpreadPreview
                leftPage={pages[start]}
                rightPage={pages[start + 1]}
                paired={paired}
                pictureAndText={book.pictureAndText}
                selected={selectedPage}
                onSelect={(side) => setSelectedPageIndex(start + side)}
                showMargins={showMargins}
              />
            ) : (
              <PagePreview
                key={selectedPage._id}
                page={selectedPage}
                pictureAndText={book.pictureAndText}
                showMargins={showMargins}
                onTextChange={handleTextChange}
                onPositionChange={handlePositionChange}
                onFontSizeChange={handleFontSizeChange}
                onSave={manualSave}
              />
            )}
          </div>
          <nav className={e.turn} aria-label="Page navigation">
            <button aria-label="Previous page" onClick={handlePrevPage} disabled={!canGoPrev}>
              <Icon name="back" />
            </button>
            <span aria-live="polite">
              {twoPages
                ? "Pages " + (start + 1) + "–" + (start + 2)
                : "Page " + (selectedPageIndex + 1)}{" "}
              of {pages.length}
            </span>
            <button aria-label="Next page" onClick={handleNextPage} disabled={!canGoNext}>
              <Icon name="next" />
            </button>
          </nav>
          <div className={e.rail}>
            <button
              aria-expanded={showThumbnails}
              aria-controls="thumbnails"
              onClick={() => setShowThumbnails(!showThumbnails)}
            >
              <Icon name="book" size={18} /> {showThumbnails ? "Hide pages" : "Show pages"}
            </button>
            {showThumbnails && (
              <p>
                {paired ? "Drag a page to move its whole spread." : "Drag pages to rearrange them."}
              </p>
            )}
          </div>
          <div id="thumbnails" hidden={!showThumbnails}>
            <PageThumbnailGrid
              coverUrl={access.coverUrl}
              pages={pages}
              pictureAndText={book.pictureAndText}
              selectedPageIndex={selectedPageIndex}
              onSelectPage={setSelectedPageIndex}
              onReorder={handleReorder}
            />
          </div>
        </section>
        <aside className={s.paper + " " + e.tools} aria-label="Edit page">
          <h2 className={s.title}>
            {front ? "Front cover" : dedication ? "Dedication" : "Page " + (selectedPageIndex + 1)}
          </h2>
          {front && (
            <>
              <p>Open your book to check the pictures and words together.</p>
              <button type="button" onClick={handleNextPage} className={s.link}>
                Open book <Icon name="next" size={17} />
              </button>
            </>
          )}
          {access.ready && !book.pictureAndText && (
            <div className={e.modes} role="group" aria-label="Edit tools">
              <button aria-pressed={tool === "words"} onClick={() => setTool("words")}>
                <Icon name="edit" size={17} />
                Text
              </button>
              <button aria-pressed={tool === "pictures"} onClick={() => setTool("pictures")}>
                <Icon name="brush" size={17} />
                Art
              </button>
            </div>
          )}
          {!front && (
            <div hidden={tool !== "words" && (!!book.pictureAndText || access.ready)}>
              <label htmlFor="page-text">
                {dedication ? "A note for your reader (optional)" : "Page text"}
              </label>
              <textarea
                id="page-text"
                placeholder={
                  dedication ? "For all the places we’ll go together…" : "Add words to this page…"
                }
                value={selectedPage.textContent}
                maxLength={Math.max(limit, selectedPage.textContent.length)}
                onChange={(event) => handleTextChange(event.target.value)}
                rows={5}
                aria-describedby="page-characters"
              />
              <small id="page-characters">
                {selectedPage.textContent.length} / {limit} characters
              </small>
              {!dedication && (
                <>
                  <fieldset>
                    <legend>Text position</legend>
                    <div className={e.positions}>
                      {(["top", "middle", "bottom"] as const).map((position) => (
                        <button
                          key={position}
                          aria-pressed={selectedPage.textPosition === position}
                          onClick={() => handlePositionChange(position)}
                        >
                          {position}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <label htmlFor="font-size">Text size</label>
                  <select
                    id="font-size"
                    value={
                      selectedPage.fontSize ??
                      (wordsOnly ? (selectedPage.pageType === "title" ? 24 : 18) : 14)
                    }
                    onChange={(event) => handleFontSizeChange(Number(event.target.value))}
                  >
                    {FONT_SIZES.map((size) => (
                      <option key={size} value={size}>
                        {size} px
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          )}
          {access.ready && !wordsOnly && (
            <div hidden={tool !== "pictures"}>
              <IllustrationTools key={selectedPage._id} page={selectedPage} access={access} />
            </div>
          )}
          <Link href={"/book/" + bookId + "/order"} className={s.link}>
            Hardcover preview
          </Link>
        </aside>
      </div>
    </div>
  );
}
