"use client";

import Image from "next/image";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { draftWriter, type SyncStatus } from "./draft-sync";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { coverCache, requestPreview, type PreviewKind } from "./preview-request";
import { CastStep, FieldError, GalleryStep, StoryStep } from "./fields";
import { DetailsStep, ReviewStep } from "./preview";
import { BookPrivacy } from "@/components/storybook/book-privacy";
import { starters } from "./starters";
import { ChooseCharacter, usePlannerAccount, type PlannerAccount } from "./collection";
import {
  addSaved,
  collectCharacters,
  loadCharacter,
  queueCharacters,
  restoreCharacterPhotos,
  type SavedCharacter,
} from "@/components/storybook/characters";
import { Garden } from "./garden";
import { storyInput } from "./story-input";
import { StoryEditor } from "./story-editor";
import { DraftComparison } from "./draft-comparison";
import { sampleArt, storeDraftCover, readDraftCover, forgetDraftCover } from "./checkout-cover";
import { Checkout } from "./checkout";
import { Icon, Sparkles } from "./icons";
import {
  type Plan,
  allowedStep,
  appearanceOf,
  bookTitle,
  withComparison,
  draftKey,
  draftText,
  hasPlanContent,
  genres,
  newPlan,
  editorStep,
  readDraft,
  sampleKey,
  settings,
  type Problem,
  stepProblem,
  steps,
  styles,
} from "./plan";
import s from "./planner.module.css";

const headings = [
  ["What kind of story?", "Choose one or mix a few. How about a bedtime mystery?"],
  [
    "Who’s in the story?",
    "Start with your hero. Friends, family, pets and favorite toys can join in, too.",
  ],
  ["Where will they go?", "Pick one place or choose several in the order you’d like to visit."],
  [
    "What’s at the heart of it?",
    "Mix goals and moods, then choose who will read and how the story sounds.",
  ],
  ["How should it look?", "Pick the look you love for your book."],
  [
    "Make it yours",
    "Try a short title and add a note for your reader. You can edit both from the preview.",
  ],
  [
    "Your free cover preview",
    "Check your details before checkout. You’ll edit the story after payment.",
  ],
];

const preview = editorStep - 1;
const shortLabels = ["Type", "Cast", "Place", "Story", "Art", "Title", "Cover"];
type DialogMode = "help" | "exit" | "reset" | "pricing" | "privacy";

function Progress({
  step,
  furthest,
  visit,
}: {
  step: number;
  furthest: number;
  visit: (i: number) => void;
}) {
  return (
    <nav aria-label="Book creation progress" className={s.progress}>
      <ol>
        {steps.map((label, i) => (
          <li key={label} data-complete={i < step}>
            <button
              type="button"
              aria-label={`Step ${i + 1} of ${steps.length}, ${label}`}
              onClick={() => visit(i)}
              disabled={i > furthest}
              aria-current={i === step ? "step" : undefined}
            >
              <span>{i < step ? <Icon name="check" size={19} /> : i + 1}</span>
              <strong className={s.longLabel}>{label}</strong>
              <strong className={s.shortLabel}>{shortLabels[i]}</strong>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

// Render the first question on the server. Only the client can restore a tab draft.
const subscribe = () => () => {};
function initialDraft(inBrowser: boolean) {
  const plan = newPlan();
  if (inBrowser) {
    try {
      const saved = sessionStorage.getItem(draftKey);
      const draft = saved && readDraft(saved);
      if (draft) return draft;
      const template = new URLSearchParams(window.location.search).get("template");
      const starter = starters.find((option) => option.id === template);
      if (starter) {
        plan.genres = [...starter.genres];
        plan.goals = [...starter.goals];
        plan.moods = [...starter.moods];
      }
      plan.cast[0].name = sessionStorage.getItem(sampleKey) || "";
    } catch {
      // Continue in memory if storage is disabled or the draft is unreadable.
    }
  }
  return { plan, step: 0 };
}

export function BookPlanner() {
  return process.env.NEXT_PUBLIC_CONVEX_URL ? <ConnectedPlanner /> : <Planner />;
}
type Start = { plan: Plan; step: number };
function ConnectedPlanner() {
  // A guest can sign in from another tab without discarding active File objects.
  const guestDraft = useRef<Start | undefined>(undefined);
  const rememberGuest = useCallback((draft?: Start) => {
    guestDraft.current = draft;
  }, []);
  const openGuest = useCallback(() => guestDraft.current ?? initialDraft(true), []);
  const account = usePlannerAccount();
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (account.signedIn && !account.loading && !account.owner)
    return (
      <p role="alert" className={s.note}>
        Please sign in again to open your books.
      </p>
    );
  if (!ready || account.loading)
    return (
      <p role="status" className={s.note}>
        Opening your workspace…
      </p>
    );
  return (
    <OpenPlanner
      key={account.owner ?? "guest"}
      account={account}
      readTab={openGuest}
      rememberGuest={rememberGuest}
    />
  );
}

function OpenPlanner({
  account,
  readTab,
  rememberGuest,
}: {
  account: PlannerAccount;
  readTab: () => Start;
  rememberGuest: (draft?: Start) => void;
}) {
  const [local] = useState(readTab);
  const [requested] = useState(() => new URLSearchParams(window.location.search).get("draft"));
  const ref = local.plan.account;
  const key = requested || (ref?.owner === account.owner ? ref?.key : undefined);
  const remote = useQuery(api.drafts.open, key && account.owner ? { key } : "skip");
  if (key && account.owner && remote === undefined)
    return (
      <p role="status" className={s.note}>
        Opening your draft…
      </p>
    );
  const cloud = remote && readDraft(remote.data);
  if (key && !cloud)
    return (
      <p className={s.note}>
        This draft isn’t available.{" "}
        <Link className={s.link} href={account.owner ? "/dashboard" : "/login"}>
          {account.owner ? "My books" : "Sign in"}
        </Link>
      </p>
    );
  const start =
    cloud && key && account.owner
      ? {
          plan: {
            ...cloud.plan,
            account: { key, owner: account.owner },
            accountCoverUrl: remote?.coverUrl ?? undefined,
          },
          step: cloud.step,
        }
      : ref && ref.owner !== account.owner
        ? { plan: newPlan(), step: 0 }
        : local;
  return (
    <Planner
      account={account}
      start={start}
      rememberGuest={rememberGuest}
      version={remote?.version}
    />
  );
}

function Planner({
  account,
  start,
  version,
  rememberGuest,
}: {
  account?: PlannerAccount;
  start?: Start;
  version?: number;
  rememberGuest?: (draft?: Start) => void;
}) {
  const inBrowser = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [opened] = useState(start);
  const initial = useMemo(() => opened ?? initialDraft(inBrowser), [opened, inBrowser]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  function makeWriter(ref?: Plan["account"], revision = 0) {
    return account?.owner
      ? draftWriter(
          ref ?? { key: crypto.randomUUID(), owner: account.owner },
          revision,
          account.persist,
          account.savePreview,
          setSyncStatus,
        )
      : undefined;
  }
  const [writer, setWriter] = useState(() => makeWriter(opened?.plan.account, version));
  const sync = writer && { writer, token: account?.token ?? null };
  const [current, setCurrent] = useState<{ plan: Plan; step: number } | null>(null);
  const { plan, step: savedStep } = current?.plan.agreed !== undefined ? current : initial;
  const step = !plan.agreed
    ? 0
    : savedStep === editorStep && !plan.manuscript
      ? preview
      : savedStep;
  const [visited, setVisited] = useState<number | null>(null);
  const furthest = visited ?? initial.step;
  const [storageFailed, setStorageFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [mode, setMode] = useState<DialogMode>("help");
  const [working, setWorking] = useState("");
  const [paintCast, setPaintCast] = useState(false);
  const [libraryError, setLibraryError] = useState("");
  const [castShortcut, setCastShortcut] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const quickPick = step === 4 && !plan.style;
  const [cache] = useState(coverCache);
  const tabCover = useMemo(() => readDraftCover(plan.draftCoverId), [plan.draftCoverId]);
  const cover = cache.get(plan) || plan.accountCoverUrl || tabCover;
  const saveNotice =
    syncStatus === "failed"
      ? "Account save failed. Keep this tab open and check My books."
      : syncStatus === "saving"
        ? "Saving to My books…"
        : syncStatus === "saved"
          ? "Saved to My books"
          : "";
  useEffect(() => {
    rememberGuest?.(writer ? undefined : { plan, step });
    if (!writer || !plan.agreed || !hasPlanContent(plan, step)) return;
    try {
      sessionStorage.setItem(draftKey, draftText({ ...plan, account: writer.account }, step));
    } catch {}
    writer.enqueue(plan, step, cover);
  }, [writer, plan, step, cover, rememberGuest]);
  const [busy, setBusy] = useState<PreviewKind | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const illustrating = busy === "cover";
  const pending = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      pending.current?.abort();
      cache.clear();
    },
    [cache],
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const hasPhotos =
    plan.cast.some((person) => person.photo && !person.restorePhotos) ||
    !!plan.detailPhotos?.length;

  const save = useCallback(
    (next: Plan, step: number) => {
      setCurrent({ plan: next, step });
      try {
        sessionStorage.setItem(
          draftKey,
          draftText(
            {
              ...next,
              account: next.agreed && hasPlanContent(next, step) ? writer?.account : undefined,
            },
            step,
          ),
        );
        if (plan.draftCoverId !== next.draftCoverId) forgetDraftCover(plan.draftCoverId);
        setStorageFailed(false);
      } catch {
        setStorageFailed(true);
      }
    },
    [plan.draftCoverId, writer],
  );

  // Rehydrate only references previously saved by this account, never file data from tab storage.
  const restore = plan.cast.some((p) => p.restorePhotos && !p.photo);
  const entries = restore ? account?.characters : undefined;
  const persist = account?.signedIn ? account.save : undefined;
  const [retry, setRetry] = useState(0);
  const needsSync = plan.agreed && !!persist && (!!plan.pendingCharacters || restore);
  useEffect(() => {
    if (!inBrowser || !persist || !needsSync || working || (restore && !entries)) return;
    let cancelled = false;
    collectCharacters(plan, persist)
      .then(async (collected) => {
        const cast = entries
          ? await restoreCharacterPhotos(collected.cast, entries)
          : collected.cast;
        if (!cancelled) save({ ...collected, cast }, step);
      })
      .catch(() => {
        if (!cancelled)
          setLibraryError(
            "We couldn’t sync your characters. Try again or continue with the details in this tab.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [inBrowser, persist, entries, plan, step, working, retry, needsSync, restore, save]);

  async function choose(entry: SavedCharacter) {
    if (working) return;
    setWorking(entry._id);
    setLibraryError("");
    try {
      update(addSaved(plan, entry, await loadCharacter(entry)));
    } catch {
      setLibraryError("We couldn’t open this character’s photos. Try selecting them again.");
    } finally {
      setWorking("");
    }
  }

  function update(patch: Partial<Plan>) {
    const next = { ...plan, ...patch };
    // Changing the main view or adding another angle should not erase an edited story.
    const sameCastText =
      patch.cast &&
      next.cast.length === plan.cast.length &&
      next.cast.every((person, i) => {
        const before = plan.cast[i];
        return (
          person.name === before.name &&
          person.age === before.age &&
          person.pronouns === before.pronouns &&
          person.role === before.role &&
          person.relationship === before.relationship &&
          person.description === before.description &&
          appearanceOf(person) === appearanceOf(before)
        );
      });
    if (
      !sameCastText &&
      patch.manuscript === undefined &&
      patch.dedication === undefined &&
      patch.coverArt === undefined &&
      patch.agreed === undefined &&
      (patch.title === undefined || bookTitle(next) !== bookTitle(plan))
    )
      next.manuscript = undefined;
    if (!next.manuscript) {
      next.alternateManuscript = undefined;
      next.previousComparisons = undefined;
      next.alternatePictures = undefined;
      next.pictures = undefined;
    }
    if ((next.draftCoverId || next.accountCoverUrl) && !cache.matches(plan, next)) {
      next.draftCoverId = undefined;
      next.accountCoverUrl = undefined;
    }
    save(next, step);
    setProblem(undefined);
  }

  function show(mode: DialogMode) {
    if (mode === "exit") save(plan, step);
    setMode(mode);
    dialog.current?.showModal();
  }

  function moveTo(
    plan: Plan,
    index: number,
    furthest: number,
    fromReview: boolean,
    focusId?: string,
  ) {
    pending.current?.abort();
    pending.current = null;
    setBusy(null);
    save(plan, index);
    setVisited(furthest);
    setEditing(fromReview);
    setCastShortcut(focusId === "add-character");
    requestAnimationFrame(() => {
      const destination = focusId && document.getElementById(focusId);
      if (destination) {
        destination.focus({ preventScroll: true });
        destination.scrollIntoView({ block: "center", behavior: "instant" });
        return;
      }
      if (document.querySelector("form [role=alert]")) return;
      heading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  }

  function visit(destination: number, fromReview = false, next = plan) {
    if (working || (busy && pending.current && next === plan)) return;
    const index = allowedStep(next, destination);
    if (index > 0 && !next.agreed) {
      setProblem({ field: "privacy", message: "Agree to the privacy policy to continue." });
      return;
    }
    setProblem(index === destination ? undefined : stepProblem(next, index));
    if (index === step && index !== destination) return;
    if (step === 1 && index > 1) {
      next = queueCharacters(next);
      if (persist && next.pendingCharacters) {
        setLibraryError("");
        setWorking("saving");
        save(next, step);
        collectCharacters(next, persist, paintCast)
          .then((saved) => {
            setPaintCast(false);
            moveTo(
              saved,
              index,
              Math.max(furthest, index),
              castShortcut ? editing : fromReview,
              castShortcut ? "cast-link" : undefined,
            );
          })
          .catch(() => {
            save({ ...next, pendingCharacters: false }, step);
            setLibraryError(
              "We couldn’t save your characters. Try again, or uncheck Save to continue without saving.",
            );
          })
          .finally(() => setWorking(""));
        return;
      }
    }
    const returning = castShortcut && index === 3;
    moveTo(
      next,
      index,
      Math.max(furthest, index),
      returning ? editing : fromReview,
      returning ? "cast-link" : undefined,
    );
  }

  function editCast() {
    setProblem(undefined);
    moveTo(plan, 1, furthest, editing, "add-character");
  }

  function advance(patch: Partial<Plan> = {}) {
    if (castShortcut) return visit(3);
    if (patch.style && patch.style !== plan.style)
      patch = {
        ...patch,
        manuscript: undefined,
        pictures: undefined,
        alternateManuscript: undefined,
        previousComparisons: undefined,
        alternatePictures: undefined,
        draftCoverId: undefined,
        accountCoverUrl: undefined,
      };
    visit(editing ? preview : step + 1, false, { ...plan, ...patch });
  }

  function ready(kind: PreviewKind) {
    if (!plan.agreed || (kind !== "title" && !bookTitle(plan))) {
      if (step !== 5) visit(5, true);
      setProblem(
        !plan.agreed
          ? { field: "privacy", message: "Please agree to the privacy policy first." }
          : { field: "title", message: "Enter a title or request a suggestion." },
      );
      return false;
    }
    return true;
  }

  function stopWriting() {
    if (busy !== "story") return;
    pending.current?.abort();
    pending.current = null;
    setBusy(null);
  }

  async function generate(kind: PreviewKind) {
    if (pending.current || step !== (kind === "story" ? preview : 5) || !ready(kind)) return;
    if (kind === "story" && plan.manuscript) {
      dialog.current?.close();
      visit(editorStep);
      return;
    }
    if (kind === "cover" && cover) {
      visit(preview);
      return;
    }
    const request = new AbortController();
    pending.current = request;
    setReviewing(false);
    setBusy(kind);
    if (kind === "cover")
      requestAnimationFrame(() => {
        heading.current?.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: "instant" });
      });
    setProblem(undefined);
    try {
      const result = await requestPreview(plan, kind, request.signal, sync, () => {
        if (!request.signal.aborted) setReviewing(true);
      });
      if (request.signal.aborted) return;
      if (result.kind === "title") {
        update({ title: result.title });
        requestAnimationFrame(() => document.getElementById("book-title")?.focus());
      } else if (result.kind === "story") {
        dialog.current?.close();
        visit(editorStep, false, {
          ...plan,
          manuscript: result.manuscript,
          pictures: result.pictures,
        });
      } else {
        const draftCoverId = await storeDraftCover(result.image);
        if (request.signal.aborted) {
          forgetDraftCover(draftCoverId);
          return;
        }
        cache.save(plan, result.image);
        visit(preview, false, { ...plan, draftCoverId });
      }
    } catch (err) {
      if (!request.signal.aborted)
        setProblem({
          field: kind,
          message:
            err instanceof Error && err.name === "TimeoutError"
              ? "Writing took too long. Your choices are still here. Try again when you’re ready."
              : err instanceof Error
                ? err.message
                : "Please try again.",
        });
    } finally {
      if (pending.current === request) {
        pending.current = null;
        setBusy(null);
      }
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (step === editorStep) return;
    if (step === preview) {
      if (ready("story")) {
        setProblem(undefined);
        show("pricing");
      }
    } else advance();
  }

  function restart() {
    dialog.current?.close();
    setPaintCast(false);
    try {
      sessionStorage.removeItem(sampleKey);
    } catch {}
    setProblem(undefined);
    setLibraryError("");
    cache.clear();
    moveTo(newPlan(), 0, 0, false);
    if (writer) {
      setWriter(makeWriter());
      setSyncStatus("idle");
      try {
        sessionStorage.removeItem(draftKey);
      } catch {}
      window.history.replaceState(null, "", "/book/new");
    }
  }

  function surprise() {
    if (step === 4) {
      const options = styles.filter((style) => style !== plan.style);
      advance({ style: options[Math.floor(Math.random() * options.length)] });
      return;
    }
    const key = step === 0 ? "genres" : "worlds";
    const options = (step === 0 ? genres : settings).filter(
      (choice) => !plan[key].includes(choice),
    );
    if (options.length)
      update({ [key]: [...plan[key], options[Math.floor(Math.random() * options.length)]] });
  }

  if (step === editorStep && plan.manuscript) {
    const splitDraft = (draft: string[]) => ({
      manuscript: draft.slice(0, -1),
      dedication: draft.at(-1) ?? "",
    });
    return (
      <StoryEditor
        text={plan.manuscript}
        pictures={plan.pictures}
        saveNotice={saveNotice}
        comparison={
          process.env.NODE_ENV === "development" &&
          inBrowser &&
          ["127.0.0.1", "localhost"].includes(window.location.hostname) && (
            <DraftComparison
              plan={plan}
              account={sync}
              onReady={(text, pictures) => save(withComparison(plan, text, pictures), step)}
              storageFailed={storageFailed}
            />
          )
        }
        choices={storyInput(plan)}
        saveNotes={(notes) => save({ ...plan, cast: cache.withArtNotes(plan, notes) }, step)}
        title={bookTitle(plan)}
        cover={cover || sampleArt(plan)[plan.coverArt]}
        byline={plan.author.trim() ? "By " + plan.author.trim() : "For " + plan.cast[0].name.trim()}
        onChange={(draft) => update(splitDraft(draft))}
        backToCover={() => visit(preview)}
        save={async (draft) => {
          if (writer) {
            writer.enqueue({ ...plan, ...splitDraft(draft) }, step, cover);
            await writer.flush();
            return "Draft saved to My books.";
          }
          sessionStorage.setItem(draftKey, draftText({ ...plan, ...splitDraft(draft) }, step));
          return "Draft saved in this tab.";
        }}
      />
    );
  }

  return (
    <div className={s.planner}>
      <Garden />
      <header className={s.top} inert={!!working}>
        <Link
          prefetch={false}
          href="/"
          className={s.logo}
          aria-label="StoryBloom home"
          onClick={(e) => {
            if (hasPhotos || cover || storageFailed) {
              e.preventDefault();
              show("exit");
            }
          }}
        >
          <Image width={50} height={48} unoptimized src="/storybloom/bloom.svg" alt="" />
          StoryBloom
        </Link>
        {saveNotice && (
          <small role={syncStatus === "failed" ? "alert" : "status"} className={s.syncNotice}>
            {saveNotice}
          </small>
        )}
        <div>
          <button type="button" className={s.help} onClick={() => show("help")} aria-label="Help">
            <Icon name="help" size={21} />
            <span>Help</span>
          </button>
          <button type="button" className={s.exit} onClick={() => show("exit")}>
            <Icon name={storageFailed ? "close" : "save"} size={18} />
            {storageFailed && !writer ? "Exit" : "Save & exit"}
          </button>
        </div>
      </header>
      <main className={s.main}>
        {needsSync &&
          !working &&
          (libraryError ? (
            <div className={s.sync} role="alert">
              {libraryError}{" "}
              <button
                type="button"
                className={s.link}
                onClick={() => {
                  setLibraryError("");
                  setRetry((n) => n + 1);
                }}
              >
                Retry
              </button>
              <button
                type="button"
                className={s.link}
                onClick={() => {
                  setLibraryError("");
                  save(
                    {
                      ...plan,
                      pendingCharacters: false,
                      cast: plan.cast.map((p) => ({ ...p, restorePhotos: false })),
                    },
                    step,
                  );
                }}
              >
                Use text only
              </button>
            </div>
          ) : (
            <p role="status" className={s.sync}>
              Restoring your characters…
            </p>
          ))}
        <div inert={!!working || !!needsSync}>
          {!illustrating && <Progress step={step} furthest={furthest} visit={visit} />}
          <form noValidate onSubmit={submit} autoComplete="off">
            <div className={s.intro} key={step}>
              <h1 ref={heading} tabIndex={-1}>
                <Sparkles />
                <span>{illustrating ? "Painting your cover" : headings[step][0]}</span>
                <Sparkles />
              </h1>
              <p>
                {illustrating
                  ? writer
                    ? "We’ll save your cover to My books when it’s ready. It can take a minute."
                    : "Keep this tab open while we illustrate your book. It can take a minute."
                  : step === preview && plan.manuscript
                    ? "Open your story to read or edit it, or check the book details below."
                    : headings[step][1]}
              </p>
            </div>
            <div key={steps[step] ?? "editor"} className={s.step}>
              {step === 1 ? (
                <>
                  {account && (
                    <ChooseCharacter
                      plan={plan}
                      account={account}
                      choose={choose}
                      loading={working}
                    />
                  )}
                  <CastStep
                    plan={plan}
                    update={update}
                    problem={problem}
                    signedIn={!!persist}
                    paint={paintCast}
                    setPaint={setPaintCast}
                  />
                  {libraryError && !needsSync && (
                    <p className={s.sync} role="alert">
                      {libraryError}
                    </p>
                  )}
                </>
              ) : step === 3 ? (
                <StoryStep plan={plan} update={update} problem={problem} editCast={editCast} />
              ) : step === 5 ? (
                <DetailsStep
                  plan={plan}
                  update={update}
                  busy={busy}
                  problem={problem}
                  author={account?.author}
                  suggest={() => generate("title")}
                />
              ) : step === preview ? (
                <ReviewStep
                  cover={cover}
                  plan={plan}
                  update={update}
                  openDraft={plan.manuscript ? () => visit(editorStep) : undefined}
                  edit={(i) => visit(i, true)}
                />
              ) : (
                <GalleryStep
                  plan={plan}
                  update={update}
                  problem={problem}
                  step={step}
                  advance={advance}
                />
              )}
            </div>

            {step === 0 && (
              <div className={s.agreement}>
                <FieldError problem={problem} field="privacy" target="privacy-agreement" />
                <label>
                  <input
                    id="privacy-agreement"
                    type="checkbox"
                    checked={plan.agreed}
                    onChange={(e) => update({ agreed: e.target.checked })}
                    aria-invalid={problem?.field === "privacy"}
                    aria-label="I agree to the privacy policy"
                  />{" "}
                  I agree to the
                </label>
                <button className={s.link} type="button" onClick={() => show("privacy")}>
                  privacy policy
                </button>
              </div>
            )}
            {storageFailed && !writer && (
              <p role="status" className={s.note}>
                Tab storage is unavailable. Leaving the page will clear your plan.
              </p>
            )}
            {!illustrating && (
              <div
                className={s.actions}
                data-quick={quickPick}
                data-gallery={step === 0 || step === 2 || (step === 4 && !quickPick)}
                data-details={step === 5}
                data-narrow={step === 1 || step === 3 || step === 5}
              >
                {step > 0 && !editing && !castShortcut && (
                  <button type="button" className={s.back} onClick={() => visit(step - 1)}>
                    <Icon name="back" />
                    Back
                  </button>
                )}
                {(step === 4 ||
                  (step === 0 && genres.some((g) => !plan.genres.includes(g))) ||
                  (step === 2 && settings.some((w) => !plan.worlds.includes(w)))) && (
                  <button type="button" className={s.surprise} onClick={surprise}>
                    <Icon name="shuffle" size={21} />
                    Surprise me
                  </button>
                )}
                {step === preview && (
                  <button className={s.reset} type="button" onClick={() => show("reset")}>
                    Start a new book
                  </button>
                )}
                {step === 5 && !cover && (
                  <>
                    <button type="submit" className={s.link} disabled={!!busy}>
                      Use sample art
                    </button>
                    <button
                      type="button"
                      className={s.primary}
                      disabled={!!busy}
                      onClick={() => generate("cover")}
                    >
                      <Icon name="magic" /> Generate free cover
                    </button>
                  </>
                )}
                {!quickPick && step !== preview && (step !== 5 || cover) && (
                  <button className={s.primary} disabled={!!busy} type="submit">
                    {working === "saving"
                      ? "Saving characters…"
                      : castShortcut
                        ? "Back to story"
                        : editing
                          ? "Back to preview"
                          : step === 5
                            ? "See my free cover"
                            : "Continue"}
                    <Icon name="next" size={22} />
                  </button>
                )}
              </div>
            )}
          </form>
        </div>
      </main>
      <dialog
        ref={dialog}
        onClose={() => {
          stopWriting();
          if (mode === "pricing") setProblem(undefined);
          setMode("help");
        }}
        className={s.dialog}
        aria-labelledby="dialog-title"
      >
        <button
          type="button"
          aria-label="Close"
          className={s.close}
          onClick={() => dialog.current?.close()}
        >
          <Icon name="close" />
        </button>
        <h2 id="dialog-title">
          {mode === "pricing"
            ? busy === "story"
              ? bookTitle(plan)
              : "Your digital book"
            : mode === "privacy"
              ? "Book privacy policy"
              : mode === "help"
                ? "A little help"
                : mode === "reset"
                  ? "Start a new book?"
                  : storageFailed
                    ? "Leave without saving?"
                    : "Save your place?"}
        </h2>
        {mode === "help" && (
          <>
            <p>
              Pick a story and an art style, then add the title and dedication. You can edit all
              your choices from the cover preview.
            </p>
            <p>
              The cover preview is free. After checkout, edit your story before approving the
              artwork. Requesting an AI title or cover sends your book details to OpenAI. If you add
              photos, they guide your illustrations.
            </p>
            <Link href="/help" target="_blank" rel="noopener" className={s.link}>
              See the step-by-step guides
            </Link>
            <button className={s.link} type="button" onClick={() => setMode("reset")}>
              Start over
            </button>
          </>
        )}
        {mode === "privacy" && <BookPrivacy />}
        {mode === "pricing" &&
          needsSync &&
          (libraryError ? (
            <p role="alert">{libraryError} Close this window to retry.</p>
          ) : (
            <p role="status">Saving your characters…</p>
          ))}
        {mode === "pricing" && !needsSync && (
          <Checkout
            plan={{ ...plan, account: writer?.account }}
            cover={cover}
            busy={busy === "story"}
            reviewing={reviewing}
            stopWriting={stopWriting}
            error={problem?.field === "story" ? problem.message : ""}
            testStory={
              process.env.NODE_ENV === "development" &&
              inBrowser &&
              ["127.0.0.1", "localhost"].includes(window.location.hostname)
                ? () => generate("story")
                : undefined
            }
          />
        )}
        {mode === "reset" && <p>This will clear the current plan and its photos from this tab.</p>}
        {mode === "exit" && (
          <p>
            {writer && syncStatus === "failed"
              ? saveNotice
              : writer && syncStatus === "saved"
                ? "Your choices, drafts and generated artwork are saved to My books."
                : writer && syncStatus === "saving"
                  ? "Saving to My books…"
                  : storageFailed
                    ? "This browser can’t save your plan. Leaving will clear it."
                    : hasPlanContent(plan, step)
                      ? "Your choices and text stay in this tab until you close it. Choose Resume draft on the homepage or in My books to pick up here."
                      : "You haven’t made any choices yet. Choose Create a book when you’re ready to start."}{" "}
            {hasPhotos && "You’ll need to add photos and their notes again."}{" "}
            {!writer &&
              cover &&
              (tabCover && !storageFailed
                ? "Your cover stays with this draft in this tab."
                : "This tab couldn’t save your cover. It’s only available until you leave this page.")}
          </p>
        )}
        {mode !== "pricing" && (
          <div className={s.actions}>
            {(mode === "exit" || mode === "reset") && (
              <button type="button" className={s.back} onClick={() => dialog.current?.close()}>
                Keep editing
              </button>
            )}
            {mode === "exit" ? (
              writer && (syncStatus === "saving" || syncStatus === "failed") ? (
                <button
                  type="button"
                  className={s.primary}
                  disabled={syncStatus === "saving"}
                  onClick={() => writer.enqueue(plan, step, cover)}
                >
                  {syncStatus === "saving" ? "Saving…" : "Retry save"}
                </button>
              ) : (
                <Link prefetch={false} className={s.primary} href={writer ? "/dashboard" : "/"}>
                  {storageFailed && !writer ? "Leave" : "Save & exit"}
                </Link>
              )
            ) : (
              <button
                className={s.primary}
                type="button"
                onClick={() => (mode === "reset" ? restart() : dialog.current?.close())}
              >
                {mode === "reset" ? "Start over" : "Got it"}
              </button>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
