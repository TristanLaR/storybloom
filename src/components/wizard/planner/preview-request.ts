import { scenePages } from "../../../../convex/lib/bookLayout";
import type { DraftWriter } from "./draft-sync";
import {
  type Plan,
  appearanceOf,
  photosFor,
  detailLabels,
  bookTitle,
  custom,
  draftText,
  steps,
} from "./plan";

export type PreviewKind = "title" | "cover" | "story";

function previewDraft(plan: Plan) {
  return draftText(
    {
      ...plan,
      title: bookTitle(plan),
      cast: plan.cast.map((p) => ({ ...p, appearance: appearanceOf(p) })),
      pageEdits: {},
      manuscript: undefined,
      coverArt: "style",
      ownGenre: plan.genres.includes(custom) ? plan.ownGenre : "",
      ownWorld: plan.worlds.includes(custom) ? plan.ownWorld : "",
      ownGoal: plan.goals.includes(custom) ? plan.ownGoal : "",
      ownMood: plan.moods.includes(custom) ? plan.ownMood : "",
    },
    steps.length - 1,
    true,
  );
}

// Keep a small set of matching covers for this wizard. File identity matters
// even for two pasted photos with the same size and filename.
export function coverCache() {
  const ids = new WeakMap<File, number>();
  let last = 0;
  const covers = new Map<string, string>();
  function id(file: File) {
    if (!ids.has(file)) ids.set(file, ++last);
    return ids.get(file);
  }
  function key(plan: Plan) {
    return JSON.stringify([
      previewDraft({ ...plan, dedication: "" }),
      plan.cast.map((person) => photosFor(person).map(id)),
      plan.detailPhotos?.map(({ file, label }) => [id(file), label.trim()]) ?? [],
    ]);
  }
  function drop(id: string) {
    const url = covers.get(id)!;
    covers.delete(id);
    if (![...covers.values()].includes(url)) URL.revokeObjectURL(url);
  }
  return {
    matches: (before: Plan, after: Plan) => key(before) === key(after),
    get: (plan: Plan) => covers.get(key(plan)) ?? "",
    save(plan: Plan, image: Blob) {
      const id = key(plan);
      if (covers.has(id)) drop(id);
      if (covers.size >= 3) drop(covers.keys().next().value!);
      covers.set(id, URL.createObjectURL(image));
    },
    // Editing future artwork in the story editor deliberately keeps this preview.
    withArtNotes(plan: Plan, notes: string[]) {
      const cast = plan.cast.map((c, i) => ({ ...c, illustrationNotes: notes[i] || undefined }));
      const url = covers.get(key(plan));
      const next = key({ ...plan, cast });
      if (url && url !== covers.get(next)) {
        if (covers.has(next)) drop(next);
        covers.set(next, url);
        if (covers.size > 3) drop(covers.keys().next().value!);
      }
      return cast;
    },
    clear() {
      for (const id of covers.keys()) drop(id);
    },
  };
}

export function previewForm(plan: Plan, kind: PreviewKind) {
  if (!plan.agreed) throw new Error("Please agree to the privacy policy first.");
  const data = new FormData();
  data.set("kind", kind);
  data.set("draft", previewDraft(plan));
  for (const label of detailLabels(plan)) data.append("detailLabel", label);
  if (kind === "cover") {
    plan.cast.forEach((person, index) => {
      photosFor(person).forEach((file, view) =>
        data.append("photo" + index, file, "character-" + index + "-" + view),
      );
    });
    plan.detailPhotos?.forEach(({ file }, index) =>
      data.append("detailPhoto", file, "detail-" + index),
    );
  }
  return data;
}

// A network chunk can split either a JSON object or a multibyte character.
async function readProgress(response: Response, onReview: () => void) {
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  if (!reader) throw new Error("The story connection closed. Please try again.");
  let pending = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) throw new Error("The story connection closed. Please try again.");
      const lines = (pending + value).split("\n");
      pending = lines.pop()!;
      for (const line of lines) {
        const event = JSON.parse(line);
        if (event.stage === "review") onReview();
        if (event.stage === "complete") {
          if (event.error) throw new Error(event.error);
          return event;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

let guestStoryKey: string | undefined;

export async function requestPreview(
  plan: Plan,
  kind: PreviewKind,
  signal: AbortSignal,
  account?: { writer: DraftWriter; token: string | null; comparison?: boolean },
  onReview?: () => void,
): Promise<
  | { kind: "title"; title: string }
  | { kind: "cover"; image: Blob }
  | { kind: "story"; manuscript: string[]; pictures?: Plan["pictures"] }
> {
  // Allow two sequential two-minute text requests plus time to save the result.
  if (kind === "story") signal = AbortSignal.any([signal, AbortSignal.timeout(260_000)]);
  const body = previewForm(plan, kind);
  if (kind === "cover") await fitCoverUpload(body);
  const sync = account
    ? await account.writer.prepare(account.token, !!account.comparison)
    : undefined;
  signal.throwIfAborted();
  const response = await fetch("/api/book-preview", {
    method: "POST",
    headers: {
      "X-StoryBloom-Preview": "1",
      ...sync?.headers,
      ...(kind === "story" && onReview && { Accept: "application/x-ndjson" }),
      ...(kind === "story" &&
        !sync && { "X-StoryBloom-Retry": (guestStoryKey ??= crypto.randomUUID()) }),
    },
    body,
    signal,
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new Error(problem?.error || "We couldn't create your preview. Please try again.");
  }
  const version = Number(response.headers.get("X-StoryBloom-Version"));
  const input = String(body.get("draft"));
  if (kind === "story") {
    const result =
      onReview && response.headers.get("content-type")?.includes("application/x-ndjson")
        ? await readProgress(response, onReview)
        : await response.json();
    const { manuscript, pictures } = result;
    if (
      !Array.isArray(manuscript) ||
      manuscript.length !== scenePages ||
      manuscript.some((line) => typeof line !== "string")
    )
      throw new Error("We couldn’t load your story.");
    if (!sync) guestStoryKey = undefined;
    sync?.complete(result.version ?? version, { kind, input, manuscript, pictures });
    return { kind, manuscript, pictures };
  }
  if (kind === "title") {
    const { title } = await response.json();
    if (!title || typeof title !== "string") throw new Error("We couldn’t suggest a title.");
    sync?.complete(version, { kind, input, text: title });
    return { kind, title };
  }
  const image = await response.blob();
  if (image.type !== "image/jpeg" || !image.size) throw new Error("We couldn’t load your cover.");
  sync?.complete(version, {
    kind,
    input,
    jpeg: version === 0 ? await image.arrayBuffer() : undefined,
  });
  return { kind, image };
}

// Keep multi-image form uploads under 4 MiB. Small requests and the originals
// retained for checkout stay untouched. Process large files one at a time.
async function fitCoverUpload(form: FormData) {
  const photos = Array.from(form.entries()).filter(
    (entry): entry is [string, File] => typeof entry[1] !== "string",
  );
  const budget = 4 * 1024 * 1024;
  if (photos.reduce((n, [, file]) => n + file.size, 0) <= budget) return;
  const perPhoto = Math.floor(budget / photos.length);
  for (const [name] of photos) form.delete(name);
  for (const [name, file] of photos) {
    form.append(name, file.size <= perPhoto ? file : await smallerPhoto(file, perPhoto), file.name);
  }
}

async function smallerPhoto(file: File, budget: number) {
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Unable to prepare photos. Try smaller files.");
    for (const side of [1536, 1152, 896, 640, 448]) {
      const scale = Math.min(1, side / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.88),
      );
      if (blob && blob.size <= budget) return blob;
    }
    throw new Error("Try a smaller photo for the cover.");
  } finally {
    image.close();
  }
}
