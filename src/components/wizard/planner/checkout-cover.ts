import { genres, settings, styles, type Plan } from "./plan";

// Store only the generated JPEG. A draft carries a small reference so edits and
// switching between drafts don't copy the entire image into every storage write.
const draftPrefix = "storybloom:draft-cover:v1:";
const jpegPrefix = "data:image/jpeg;base64,";

export async function storeDraftCover(image: Blob) {
  if (image.type !== "image/jpeg" || !image.size) return;
  try {
    const bytes = new Uint8Array(await image.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192)
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    const id = crypto.randomUUID();
    sessionStorage.setItem(draftPrefix + id, jpegPrefix + btoa(binary));
    return id;
  } catch {
    // A full or blocked tab can still use the in-memory cover.
  }
}

export function readDraftCover(id?: string) {
  if (id) {
    try {
      const data = sessionStorage.getItem(draftPrefix + id);
      if (data?.startsWith(jpegPrefix)) return data;
    } catch {}
  }
  return "";
}

export function forgetDraftCover(id?: string) {
  if (id) {
    try {
      sessionStorage.removeItem(draftPrefix + id);
    } catch {}
  }
}

export function sampleArt(plan: Plan) {
  function image(sheet: string, index: number) {
    return index < 0
      ? "/storybloom/forest.webp"
      : "/storybloom/wizard/" + sheet + "-" + index + ".webp";
  }
  return {
    genre: image("genre", genres.indexOf(plan.genres[0])),
    world: image("world", settings.indexOf(plan.worlds[0])),
    style: image("style", styles.indexOf(plan.style)),
  };
}

// Only sample artwork needs a tab-local fallback. Keep reading older cached previews.
const key = "storybloom:checkout-cover:v1";

export async function rememberCover(bookId: string, source: string, byline: string) {
  try {
    sessionStorage.removeItem(key);
    sessionStorage.setItem(key, JSON.stringify({ bookId, cover: source, byline }));
  } catch {
    // Blocked or full storage must not prevent the customer reaching checkout.
  }
}

export function checkoutCover(bookId: string) {
  try {
    const item = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      item?.bookId === bookId &&
      typeof item.byline === "string" &&
      typeof item.cover === "string" &&
      (item.cover.startsWith("data:image/jpeg;base64,") ||
        /^\/storybloom\/(wizard\/)?[a-z0-9-]+\.webp$/.test(item.cover))
    ) {
      return { cover: item.cover as string, byline: item.byline as string };
    }
  } catch {
    // The book is still editable without a cached preview.
  }
}
