import type { PDFFont } from "pdf-lib";

// Keep intentional line breaks (especially verse) when the page has room.
// Try flowing the same words again only if no readable size fits. The saved
// manuscript is unchanged. Dimensions here are in typographic points.
export function* passageLayouts(text: string, start: number, height: number, step = 1) {
  const original = text.trim().replace(/\r\n?/g, "\n");
  const lines = original.split("\n").length;
  const minimum = 10;
  // Skip layouts whose explicit lines alone are taller than the entire page.
  for (let size = start; size >= minimum; size -= step) {
    if (lines * size <= height) yield { text: original, size };
  }
  if (lines > 1) {
    const flowed = original.replace(/\s*\n\s*/g, " ");
    for (let size = start; size >= minimum; size -= step) yield { text: flowed, size };
  }
}

export function wrapText(
  text: string,
  maxWidth: number,
  font: Pick<PDFFont, "widthOfTextAtSize">,
  fontSize: number,
): string[] {
  const fits = (line: string) => font.widthOfTextAtSize(line, fontSize) <= maxWidth;
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (fits(next)) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      if (fits(word)) {
        line = word;
        continue;
      }
      // A drawn-out sound or an unbroken name can exceed a single line.
      line = "";
      for (const letter of word) {
        if (!fits(line + letter)) {
          if (!line) throw new Error("Text does not fit the page.");
          lines.push(line);
          line = "";
        }
        line += letter;
      }
    }
    lines.push(line);
  }
  return lines;
}
