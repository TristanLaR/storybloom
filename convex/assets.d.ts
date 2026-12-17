// Esbuild's import attribute bundles this file as raw bytes for Node actions.
declare module "*storybloom/portrait.webp" {
  const bytes: Uint8Array<ArrayBuffer>;
  export default bytes;
}
