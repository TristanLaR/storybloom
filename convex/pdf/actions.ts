"use node";

import { action, internalAction, type ActionCtx } from "../_generated/server";
import { LuluApiClient } from "../lulu/client";
import { isTextPage } from "../lib/bookLayout";
import { passageLayouts, wrapText } from "./text";
import { coverLettering, dedicationSheet, interiorPdf, wrapPdf } from "./print";
import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { layerPlacement } from "../lib/placement";
import { api, internal } from "../_generated/api";
import { PDFDocument, PDFName, rgb, StandardFonts } from "pdf-lib";

// Lulu print specifications for 8.75" x 8.75" square book
const PRINT_SPECS = {
  // Page size in points (72 points = 1 inch)
  pageWidth: 8.75 * 72, // 630 points
  pageHeight: 8.75 * 72, // 630 points

  // Bleed area (0.125" on all sides)
  bleedSize: 0.125 * 72, // 9 points

  // Safety margin (0.5" from edge after trim)
  safetyMargin: 0.5 * 72, // 36 points

  // Text area (within safety margins)
  get textAreaX() {
    return this.safetyMargin;
  },
  get textAreaY() {
    return this.safetyMargin;
  },
  get textAreaWidth() {
    return this.pageWidth - this.safetyMargin * 2;
  },
  get textAreaHeight() {
    return this.pageHeight - this.safetyMargin * 2;
  },
};

// Font sizes in points
const FONT_SIZES = {
  title: 36,
  author: 18,
  storyText: 14,
  pageNumber: 10,
};

// Text position mappings
const TEXT_POSITIONS: Record<string, number> = {
  top: 0.85, // 85% from bottom
  middle: 0.5, // 50% from bottom
  bottom: 0.15, // 15% from bottom
};

type BookData = Doc<"books">;
type PageData = Doc<"pages">;

function readArtwork(ctx: ActionCtx) {
  return async (id: Id<"_storage">) => {
    const file = await ctx.storage.get(id);
    if (!file) throw new Error("Missing illustration.");
    return Buffer.from(await file.arrayBuffer());
  };
}

async function storePdf(ctx: ActionCtx, bytes: Uint8Array) {
  return ctx.storage.store(new Blob([Uint8Array.from(bytes).buffer], { type: "application/pdf" }));
}

// Generate the interior PDF
export const generateInteriorPdf = action({
  args: {
    bookId: v.id("books"),
    digital: v.literal(true),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ success: boolean; storageId: string; pageCount: number; url: string | null }> => {
    // Get the book data
    const book = (await ctx.runQuery(api.books.queries.getBook, {
      bookId: args.bookId,
    })) as BookData | null;

    if (!book) {
      throw new Error("Book not found");
    }

    // Get all pages
    const pages = (await ctx.runQuery(internal.pages.queries.getBookPagesInternal, {
      bookId: args.bookId,
    })) as PageData[] | null;

    if (!pages || pages.length === 0) {
      throw new Error("No pages found for this book");
    }

    // Create the digital PDF document
    const pdfDoc = await PDFDocument.create();

    // Planner covers stand alone so even-numbered pictures face their words.
    if (book.pictureAndText && !book.coverImageId) throw new Error("Missing book cover.");
    if (book.pairedSpreads && book.coverImageId) {
      pdfDoc.catalog.set(
        PDFName.of("PageLayout"),
        PDFName.of(book.pictureAndText ? "TwoPageRight" : "TwoPageLeft"),
      );
    }

    // Embed standard fonts
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const serif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
    const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);

    async function embed(id: Id<"_storage">) {
      const blob = await ctx.storage.get(id);
      if (!blob) throw new Error("Missing artwork.");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const image = isJpeg(bytes)
        ? await pdfDoc.embedJpg(bytes)
        : isPng(bytes)
          ? await pdfDoc.embedPng(bytes)
          : null;
      if (!image) throw new Error("Unsupported image format.");
      // Release each decoded high-resolution pixel buffer before opening the next layer.
      await image.embed();
      return image;
    }

    const { pageWidth: width, pageHeight: height } = PRINT_SPECS;
    if (book.coverImageId) {
      const cover = pdfDoc.addPage([width, height]);
      cover.drawImage(await embed(book.coverImageId), { x: 0, y: 0, width, height });
      if (book.previewCoverId || book.pictureAndText) {
        const lettering = await pdfDoc.embedPng(await coverLettering(book, 1536));
        cover.drawImage(lettering, { x: 0, y: 0, width, height });
        await lettering.embed();
      } else {
        const size = Math.min(34, (width - 80) / helveticaBold.widthOfTextAtSize(book.title, 1));
        cover.drawRectangle({
          x: 0,
          y: height - 110,
          width,
          height: 82,
          color: rgb(1, 1, 1),
          opacity: 0.82,
        });
        cover.drawText(book.title, {
          font: helveticaBold,
          size,
          y: height - 78,
          x: (width - helveticaBold.widthOfTextAtSize(book.title, size)) / 2,
        });
      }
    }

    // Process each page
    for (const bookPage of pages) {
      // The printed interior has a title leaf behind its separate jacket.
      if (book.pictureAndText && bookPage.pageType === "title") continue;
      // Create a new PDF page with bleed
      const page = pdfDoc.addPage([PRINT_SPECS.pageWidth, PRINT_SPECS.pageHeight]);

      if (bookPage.pageType === "dedication") {
        const sheet = await pdfDoc.embedJpg(await dedicationSheet(bookPage.textContent));
        page.drawImage(sheet, { x: 0, y: 0, width, height });
        await sheet.embed();
        continue;
      }
      const prose = isTextPage(bookPage, book.pictureAndText);
      if (prose && !bookPage.textContent.trim()) throw new Error("Missing page text.");
      page.drawRectangle({
        x: 0,
        y: 0,
        width: PRINT_SPECS.pageWidth,
        height: PRINT_SPECS.pageHeight,
        color: prose ? rgb(1, 0.984, 0.937) : rgb(1, 1, 1),
      });

      if (!prose) {
        if (!bookPage.imageId) throw new Error("Finish illustrating all pages before export.");
        const base = await embed(bookPage.imageId);
        const scale = Math.max(width / base.width, height / base.height);
        page.drawImage(base, {
          x: (width - base.width * scale) / 2,
          y: (height - base.height * scale) / 2,
          width: base.width * scale,
          height: base.height * scale,
        });
        for (const layer of bookPage.layers ?? []) {
          page.drawImage(await embed(layer.imageId), layerPlacement(layer, width, height));
        }
      }

      // Draw text content
      if (bookPage.textContent) {
        const textY = PRINT_SPECS.pageHeight * TEXT_POSITIONS[bookPage.textPosition || "bottom"];

        const font = prose
          ? bookPage.pageType === "title"
            ? serifBold
            : serif
          : bookPage.pageType === "title"
            ? helveticaBold
            : helvetica;
        const initialSize =
          bookPage.fontSize ??
          (bookPage.pageType === "title" ? FONT_SIZES.title : prose ? 22 : FONT_SIZES.storyText);
        const textBlockWidth = PRINT_SPECS.textAreaWidth - 40;
        const availableHeight = PRINT_SPECS.textAreaHeight - 40 - 24;
        const layouts = prose
          ? passageLayouts(bookPage.textContent, initialSize, availableHeight)
          : [{ text: bookPage.textContent, size: initialSize }];
        let fontSize = initialSize;
        let textLines: string[] | undefined;
        for (const { text, size } of layouts) {
          const lines = wrapText(text, textBlockWidth, font, size);
          if (prose && lines.length * size * 1.4 > availableHeight) continue;
          textLines = lines;
          fontSize = size;
          break;
        }
        if (!textLines) throw new Error("Text does not fit the page.");
        const lineHeight = fontSize * 1.4;
        const textBlockHeight = textLines.length * lineHeight + 24;

        // Calculate text block position
        const textBlockX = (PRINT_SPECS.pageWidth - textBlockWidth) / 2;
        let textBlockY = textY - textBlockHeight / 2;

        // Ensure text stays within safety margins
        textBlockY = Math.max(
          PRINT_SPECS.safetyMargin + 20,
          Math.min(
            PRINT_SPECS.pageHeight - PRINT_SPECS.safetyMargin - textBlockHeight - 20,
            textBlockY,
          ),
        );

        if (!prose)
          page.drawRectangle({
            x: textBlockX - 16,
            y: textBlockY - 12,
            width: textBlockWidth + 32,
            height: textBlockHeight + 24,
            color: rgb(1, 1, 1),
            opacity: 0.85,
            borderColor: rgb(0.9, 0.9, 0.9),
            borderWidth: 1,
          });

        let currentY = textBlockY + textBlockHeight - lineHeight + (prose ? 12 : 0);

        for (const line of textLines) {
          const textWidth = font.widthOfTextAtSize(line, fontSize);
          const textX = (PRINT_SPECS.pageWidth - textWidth) / 2; // Center text

          page.drawText(line, {
            x: textX,
            y: currentY,
            size: fontSize,
            font,
            color: prose ? rgb(0.09, 0.18, 0.31) : rgb(0.1, 0.1, 0.1),
          });

          currentY -= lineHeight;
        }
      }

      // Add page number (except for title and back cover)
      if (bookPage.pageType === "story" && (!book.pictureAndText || prose)) {
        const pageNumText = String(bookPage.pageNumber);
        const pageNumWidth = helvetica.widthOfTextAtSize(pageNumText, FONT_SIZES.pageNumber);

        page.drawText(pageNumText, {
          x: (PRINT_SPECS.pageWidth - pageNumWidth) / 2,
          y: PRINT_SPECS.safetyMargin / 2,
          size: FONT_SIZES.pageNumber,
          font: helvetica,
          color: rgb(0.5, 0.5, 0.5),
        });
      }
    }

    // Generate the PDF bytes
    const pdfBytes = await pdfDoc.save();

    const storageId = await storePdf(ctx, pdfBytes);
    return {
      success: true,
      storageId,
      pageCount: pdfDoc.getPageCount(),
      url: await ctx.storage.getUrl(storageId),
    };
  },
});

// Helper function to check if bytes are PNG
function isPng(bytes: Uint8Array): boolean {
  return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

// Helper function to check if bytes are JPEG
function isJpeg(bytes: Uint8Array): boolean {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

// Generate the pair from one snapshot and reuse it when a validation is retried.
export const generatePrintProof = internalAction({
  args: { bookId: v.id("books") },
  handler: async (
    ctx,
    { bookId },
  ): Promise<{
    pageCount: number;
    lowResolution: boolean;
    coverUrl: string;
    interiorUrl: string;
  }> => {
    const book = await ctx.runQuery(api.books.queries.getBookWithPages, { bookId });
    if (!book?.coverImageId || book.awaitingApproval || book.status === "generating")
      throw new Error("Book unavailable.");
    const pages = book.pages.sort((a, b) => a.pageNumber - b.pageNumber);
    const pageCount = pages.length;
    const dimensions = await new LuluApiClient().dimensions(pageCount);
    const revision = pages.map((page) => page.updatedAt);
    const cached = book.printProof;
    if (
      cached &&
      book.interiorPdfId &&
      book.coverPdfId &&
      cached.bookUpdated === book.updatedAt &&
      cached.width === dimensions.width &&
      cached.height === dimensions.height &&
      cached.pages.length === pageCount &&
      cached.pages.every((time, i) => time === revision[i])
    ) {
      const coverUrl = await ctx.storage.getUrl(book.coverPdfId);
      const interiorUrl = await ctx.storage.getUrl(book.interiorPdfId);
      if (coverUrl && interiorUrl)
        return { coverUrl, interiorUrl, pageCount, lowResolution: cached.lowResolution };
    }
    const read = readArtwork(ctx);
    const cover = await wrapPdf(book, dimensions, read);
    const interior = await interiorPdf(pages, read, book.pictureAndText);
    const lowResolution = cover.lowResolution || interior.lowResolution;
    const coverPdfId = await storePdf(ctx, cover.bytes);
    const interiorPdfId = await storePdf(ctx, interior.bytes);
    const saved = await ctx.runMutation(internal.books.internalMutations.savePrintProof, {
      bookId,
      coverPdfId,
      interiorPdfId,
      printProof: { bookUpdated: book.updatedAt, pages: revision, lowResolution, ...dimensions },
    });
    if (!saved) {
      // Only discard files made by this attempt, never a previously saved proof.
      await Promise.all([ctx.storage.delete(coverPdfId), ctx.storage.delete(interiorPdfId)]);
      throw new Error("The book changed during PDF generation.");
    }
    const coverUrl = await ctx.storage.getUrl(coverPdfId);
    const interiorUrl = await ctx.storage.getUrl(interiorPdfId);
    if (!coverUrl || !interiorUrl) throw new Error("Missing print files.");
    return { coverUrl, interiorUrl, pageCount, lowResolution };
  },
});

// Get cover PDF URL
export const getCoverPdfUrl = action({
  args: {
    bookId: v.id("books"),
  },
  handler: async (ctx, args): Promise<string | null> => {
    const book = (await ctx.runQuery(api.books.queries.getBook, {
      bookId: args.bookId,
    })) as BookData | null;

    if (!book || !book.coverPdfId) {
      return null;
    }

    const url: string | null = await ctx.storage.getUrl(book.coverPdfId);
    return url;
  },
});

// Generate a preview/download URL for the PDF
export const getInteriorPdfUrl = action({
  args: {
    bookId: v.id("books"),
  },
  handler: async (ctx, args): Promise<string | null> => {
    const book = (await ctx.runQuery(api.books.queries.getBook, {
      bookId: args.bookId,
    })) as BookData | null;

    if (!book || !book.interiorPdfId) {
      return null;
    }

    const url = await ctx.storage.getUrl(book.interiorPdfId);
    return url;
  },
});
