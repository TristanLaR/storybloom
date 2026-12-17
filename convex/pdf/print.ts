"use node";
import sharp from "sharp";
import { passageLayouts } from "./text";
import { PDFDocument } from "pdf-lib";
import type { Doc, Id } from "../_generated/dataModel";
import { hardcover, printItem } from "../lulu/product";
import { bookCredit, isTextPage } from "../lib/bookLayout";
import { layerPlacement } from "../lib/placement";

type ImageReader = (id: Id<"_storage">) => Promise<Buffer>;
type Page = Doc<"pages">;
const dpi = 300;
const paper = hardcover.trim + 2 * hardcover.bleed;
const pixels = Math.round(paper * dpi);
const cream = "#fffbef";
const atDpi = (pt: number) => Math.round((pt * dpi) / 72);

function escapeText(s: string) {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// Pango typesets the user's text before flattening, including accented names.
// The print PDFs contain opaque RGB artwork, with no unembedded PDF fonts.
async function label(
  text: string,
  width: number,
  size: number,
  weight: "Bold" | "Regular",
  maxHeight: number,
  style: "cover" | "prose" | "default" = "default",
) {
  const pad = Math.round(dpi * 0.14);
  const height = ((maxHeight - 2 * pad) * 72) / dpi;
  for (const { text: copy, size: font } of passageLayouts(text, size, height, 2)) {
    const rendered = await sharp({
      text: {
        text:
          '<span foreground="' +
          (style === "cover" ? "#fffae9" : "#172f4e") +
          '">' +
          escapeText(copy) +
          "</span>",
        font: (style === "default" ? "DejaVu Sans " : "DejaVu Serif ") + weight + " " + font,
        dpi,
        width: width - 2 * pad,
        align: "centre",
        rgba: true,
        wrap: "word-char",
      },
    })
      .png()
      .toBuffer({ resolveWithObject: true });
    if (rendered.info.height + 2 * pad > maxHeight) continue;
    if (style === "cover") return rendered;
    return sharp(rendered.data)
      .flatten({ background: cream })
      .extend({ top: pad, bottom: pad, left: pad, right: pad, background: cream })
      .png()
      .toBuffer({ resolveWithObject: true });
  }
  throw new Error("Text does not fit the print area.");
}

async function addImagePage(pdf: PDFDocument, jpeg: Buffer, width: number, height: number) {
  const page = pdf.addPage([width, height]);
  const image = await pdf.embedJpg(jpeg);
  page.drawImage(image, { x: 0, y: 0, width, height });
  await image.embed();
  return page;
}

// Typeset the same quiet end page for both editions, leaving clear space for the credit.
export async function dedicationSheet(note: string) {
  const margin = Math.round((0.55 + hardcover.bleed) * dpi);
  const width = pixels - 2 * margin;
  const credit = await label(bookCredit, width, 12, "Regular", margin);
  const layers: sharp.OverlayOptions[] = [
    {
      input: credit.data,
      left: Math.round((pixels - credit.info.width) / 2),
      top: pixels - margin - credit.info.height,
    },
  ];
  if (note.trim()) {
    const message = await label(note, width, 24, "Regular", pixels - 4 * margin, "prose");
    layers.push({
      input: message.data,
      left: Math.round((pixels - message.info.width) / 2),
      top: Math.round((pixels - message.info.height) / 2),
    });
  }
  return sharp({ create: { width: pixels, height: pixels, channels: 3, background: cream } })
    .composite(layers)
    .jpeg({ quality: 94, chromaSubsampling: "4:4:4" })
    .toBuffer();
}

export async function interiorPdf(pages: Page[], read: ImageReader, pictureAndText = false) {
  printItem(pages.length, 1);
  const pdf = await PDFDocument.create();
  let lowResolution = false;
  for (const [index, page] of pages.entries()) {
    const prose = isTextPage(page, pictureAndText);
    if (
      page.pageNumber !== index + 1 ||
      (prose ? page.pageType !== "dedication" && !page.textContent.trim() : !page.imageId)
    )
      throw new Error("Finish the illustrations before checking the interior.");
    const overlays: sharp.OverlayOptions[] = [];
    const image = prose
      ? sharp({ create: { width: pixels, height: pixels, channels: 3, background: cream } })
      : sharp(await read(page.imageId!));
    if (!prose) {
      const meta = await image.metadata();
      if (Math.min(meta.width, meta.height) < pixels) lowResolution = true;
    }
    for (const layer of prose ? [] : (page.layers ?? [])) {
      const box = layerPlacement(layer, pixels, pixels);
      const side = Math.round(box.width);
      if (side < 1 || side > 2 * pixels) throw new Error("Invalid layer size.");
      const x = Math.round(box.x),
        y = Math.round(pixels - box.y - box.height);
      const left = Math.max(0, x),
        top = Math.max(0, y);
      const width = Math.min(pixels, x + side) - left,
        height = Math.min(pixels, y + side) - top;
      if (width <= 0 || height <= 0) continue;
      const layerImage = sharp(await read(layer.imageId));
      const original = await layerImage.metadata();
      if (Math.min(original.width, original.height) < side) lowResolution = true;
      const input = await layerImage
        .resize(side, side, { fit: "fill" })
        .extract({ left: left - x, top: top - y, width, height })
        .png()
        .toBuffer();
      overlays.push({ input, left, top });
    }
    if (page.pageType !== "dedication" && page.textContent.trim()) {
      const title = page.pageType === "title";
      const margin = Math.round((0.55 + hardcover.bleed) * dpi);
      const text = await label(
        page.textContent,
        pixels - 2 * margin,
        Math.min(36, Math.max(12, page.fontSize ?? (title ? 32 : 18))),
        title ? "Bold" : "Regular",
        pixels - 2 * margin,
        prose ? "prose" : "default",
      );
      const top =
        page.textPosition === "top"
          ? margin
          : page.textPosition === "middle"
            ? Math.round((pixels - text.info.height) / 2)
            : pixels - margin - text.info.height;
      overlays.push({ input: text.data, left: Math.round((pixels - text.info.width) / 2), top });
    }
    const jpeg =
      page.pageType === "dedication"
        ? await dedicationSheet(page.textContent)
        : await image
            .resize(pixels, pixels, { fit: "cover" })
            .flatten({ background: cream })
            .composite(overlays)
            .toColourspace("srgb")
            .jpeg({ quality: 94, chromaSubsampling: "4:4:4" })
            .toBuffer();
    const sheet = await addImagePage(pdf, jpeg, paper * 72, paper * 72);
    sheet.setTrimBox(
      hardcover.bleed * 72,
      hardcover.bleed * 72,
      hardcover.trim * 72,
      hardcover.trim * 72,
    );
  }
  return { bytes: await pdf.save(), lowResolution };
}

export async function wrapPdf(
  book: Pick<
    Doc<"books">,
    "title" | "authorName" | "coverImageId" | "pictureAndText" | "previewCoverId" | "coverByline"
  >,
  dimensions: { width: number; height: number },
  read: ImageReader,
) {
  if (!book.coverImageId || !book.title.trim()) throw new Error("A cover is required.");
  const { width, height } = dimensions,
    w = atDpi(width),
    h = atDpi(height);
  // Keep all lettering inside the front board. The background extends over
  // both wraps, the back board and the entire spine without barcode placeholders.
  const side = Math.round(hardcover.trim * dpi);
  const wrap = Math.round((h - side) / 2),
    center = w - wrap - side / 2;
  const image = sharp(await read(book.coverImageId));
  const meta = await image.metadata();
  const art = await image
    .resize(side, side, { fit: "cover" })
    .flatten({ background: cream })
    .extend({ top: wrap, bottom: h - side - wrap, left: 0, right: wrap, extendWith: "mirror" })
    .png()
    .toBuffer();
  const layers: sharp.OverlayOptions[] = [{ input: art, top: 0, left: w - side - wrap }];
  if (book.previewCoverId || book.pictureAndText) {
    layers.push({ input: await coverLettering(book, side), top: wrap, left: w - side - wrap });
  } else {
    const title = await label(book.title, side - 2 * dpi, 32, "Bold", side / 3);
    layers.push({
      input: title.data,
      left: Math.round(center - title.info.width / 2),
      top: wrap + Math.round(dpi * 0.7),
    });
    if (book.authorName?.trim()) {
      const byline = await label("By " + book.authorName, side - 2 * dpi, 17, "Bold", side / 5);
      layers.push({
        input: byline.data,
        left: Math.round(center - byline.info.width / 2),
        top: h - wrap - Math.round(dpi * 0.7) - byline.info.height,
      });
    }
  }
  const logo = await label("StoryBloom", side / 2, 18, "Bold", dpi);
  layers.push({
    input: logo.data,
    left: wrap + Math.round((side - logo.info.width) / 2),
    top: Math.round((h - logo.info.height) / 2),
  });
  const jpeg = await sharp({ create: { width: w, height: h, channels: 3, background: cream } })
    .composite(layers)
    .jpeg({ quality: 94, chromaSubsampling: "4:4:4" })
    .toBuffer();
  const pdf = await PDFDocument.create();
  await addImagePage(pdf, jpeg, width, height);
  return { bytes: await pdf.save(), lowResolution: Math.min(meta.width, meta.height) < side };
}

// The approved JPEG stays untouched. Both exports place the same title and
// byline over it, leaving the center clear like the preview.
export async function coverLettering(
  book: Pick<Doc<"books">, "title" | "coverByline">,
  side: number,
) {
  const gradient =
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}">
    <defs><linearGradient id="shade" x2="0" y2="1">
      <stop stop-color="#0d203c" stop-opacity=".81"/>
      <stop offset=".22" stop-color="#122a4b" stop-opacity=".5"/>
      <stop offset=".48" stop-color="#122a4b" stop-opacity="0"/>
      <stop offset=".72" stop-color="#0d203c" stop-opacity="0"/>
      <stop offset="1" stop-color="#0d203c" stop-opacity=".75"/>
    </linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#shade)"/>
  </svg>`);
  const layers: sharp.OverlayOptions[] = [];
  for (const [index, text] of [book.title, book.coverByline].entries()) {
    if (!text?.trim()) continue;
    const type = await label(
      text,
      Math.round(side * 0.9),
      Math.round(((side * 72) / dpi) * (index ? 0.042 : 0.077)),
      "Bold",
      side * (index ? 0.22 : 0.4),
      "cover",
    );
    layers.push({
      input: type.data,
      left: Math.round((side - type.info.width) / 2),
      top: Math.round(side * (index ? 0.93 : 0.075)) - (index ? type.info.height : 0),
    });
  }
  return sharp(gradient).composite(layers).png().toBuffer();
}
