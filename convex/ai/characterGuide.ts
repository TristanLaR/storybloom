"use node";

import portrait from "../../public/storybloom/portrait.webp" with { type: "bytes" };

export function characterGuide() {
  // Convex bundles raw bytes. Next also checks this file and types WebP as metadata.
  if (!(portrait instanceof Uint8Array)) throw new Error("Missing drawing guide.");
  return new Blob([new Uint8Array(portrait)], { type: "image/webp" });
}
